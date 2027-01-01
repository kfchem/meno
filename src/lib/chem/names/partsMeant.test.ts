import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const first = (name: string) => { const r = readName(name); return "stopped" in r ? r.stopped.said : r.readings[0].identity; };
const is = (smiles: string) => identity(smilesInput(smiles)).text;

describe("places and parts a name says", () => {
  // (hydrogenated sterols by their known names: 5alpha with the alcohol 3beta, coprostanol 5beta; the boar's steroids, 5alpha with a double bond at 16)
  it.each([
    ["campestanol", "5alpha-campestan-3beta-ol"],
    ["6-oxocampestanol", "3beta-hydroxy-5alpha-campestan-6-one"],
    ["stigmastanol", "5alpha-stigmastan-3beta-ol"],
    ["sitostanol", "5alpha-stigmastan-3beta-ol"],
    ["ergostanol", "5alpha-ergostan-3beta-ol"],
    ["coprostanol", "5beta-cholestan-3beta-ol"],
    ["androstenone", "5alpha-androst-16-en-3-one"],
    ["androstenol", "5alpha-androst-16-en-3alpha-ol"],
    ["androstadienone", "androsta-4,16-dien-3-one"],
  ])("reads %s as %s", (name, as) => expect(first(name)).toBe(first(as)));
  // (as many places as groups, and none for the methyl: each place holds the whole group, and nothing is left out)
  it.each([
    ["2-methyl-3-hydroxy-4,5-dihydroxymethylpyridine", "Cc1ncc(CO)c(CO)c1O"],
    ["2,5-dihydroxymethylfuran", "OCc1ccc(CO)o1"],
    ["2,6-dibromomethylpyridine", "BrCc1cccc(CBr)n1"],
    ["9,10-dichloromethylanthracene", "ClCc1c2ccccc2c(CCl)c2ccccc12"],
    ["1,4-dihydroxymethylbenzene", "OCc1ccc(CO)cc1"],
    ["2,4,6-trihydroxymethylphenol", "OCc1cc(CO)c(O)c(CO)c1"],
  ])("puts the whole group on each place: %s", (name, smiles) => expect(first(name)).toBe(is(smiles)));
  // (the methyl of a benzene ring is at 1 where no other group is said to be there; a chain takes the methyl into itself)
  it.each([
    ["3,4-dihydroxymethylbenzene", "Cc1ccc(O)c(O)c1"],
    ["2,4-dichloromethylbenzene", "Cc1ccc(Cl)cc1Cl"],
    ["1,2-dichloromethylpropane", "CC(C)(Cl)CCl"],
    ["3,4-dihydroxy-5-methylpyridine", "Cc1cncc(O)c1O"],
  ])("leaves the methyl by itself: %s", (name, smiles) => expect(first(name)).toBe(is(smiles)));
  it("keeps a side and a place the name says itself", () => {
    expect(first("5beta-campestan-3beta-ol")).not.toBe(first("campestanol"));
    expect(first("5alpha-campestanol")).toBe(first("campestanol"));
    expect(first("5beta-cholestanol")).toBe(first("coprostanol"));
    expect(first("6-oxo-5alpha-campestanol")).toBe(first("6-oxocampestanol"));
    expect(first("androst-16-en-3-one")).not.toBe(first("androstenone"));
  });
  // the two sides of the ring told apart by the oxygen on 1 or by the hydrogen on 1 and 3 (P-25.1.3, P-31.1.4.2.4)
  it.each([
    ["4-aminoisoindolin-1-one", "O=C1NCc2c(N)cccc12"],
    ["7-aminoisoindolin-1-one", "O=C1NCc2cccc(N)c12"],
    ["5-methoxyisoindolin-1-one", "O=C1NCc2cc(OC)ccc12"],
    ["3-(4-fluoro-1-oxoisoindolin-2-yl)propanoic acid", "O=C1N(CCC(=O)O)Cc2c(F)cccc12"],
  ])("numbers isoindoline from the carbon beside 7a: %s", (name, smiles) => expect(first(name)).toBe(is(smiles)));

  it("says the same of isoindoline and of the hydro name", () => {
    for (const at of ["4", "5", "6", "7"]) expect(first(`${at}-bromoisoindolin-1-one`)).toBe(first(`${at}-bromo-2,3-dihydro-1H-isoindol-1-one`));
  });

  // like parents about one centre, their places left out (P-15.3.2.1): each is held away from the carbon with its own group
  it.each([
    ["iminodiethanol", "OCCNCCO"],
    ["oxydiethanol", "OCCOCCO"],
    ["thiodiethanol", "OCCSCCO"],
    ["nitrilotriethanol", "OCCN(CCO)CCO"],
  ])("holds the copies of ethanol by their other carbon: %s", (name, smiles) => expect(first(name)).toBe(is(smiles)));

  // "thiocarbamoyl" is one group with its sulfur on carbon (P-65.2.1.5), so what comes before is on its nitrogen
  it.each([
    ["4-(ethylthiocarbamoyl)benzoic acid", "CCNC(=S)c1ccc(cc1)C(=O)O"],
    ["4-(N-phenylthiocarbamoyl)benzoic acid", "OC(=O)c1ccc(cc1)C(=S)Nc1ccccc1"],
  ])("keeps thiocarbamoyl whole: %s", (name, smiles) => expect(first(name)).toBe(is(smiles)));

  // names in general use that mean one compound
  it.each([
    ["trimethylglycine", "C[N+](C)(C)CC(=O)[O-]"],
    ["trifluoromethionine", "NC(CCSC(F)(F)F)C(=O)O"],
    ["methyldibromoglutaronitrile", "N#CCCC(Br)(CBr)C#N"],
    ["4-hydroxyphenylethanolamine", "NCC(O)c1ccc(O)cc1"],
    ["p-hydroxyphenylethanolamine", "NCC(O)c1ccc(O)cc1"],
    ["2-methyl-4-chlorophenoxyacetic acid", "Cc1cc(Cl)ccc1OCC(=O)O"],
  ])("reads what is meant: %s", (name, smiles) => expect(first(name)).toBe(is(smiles)));
});
