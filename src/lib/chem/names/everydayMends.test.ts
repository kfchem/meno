import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const first = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings[0].identity;
};
const all = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [] : r.readings;
};
const same = (smiles: string) => identity(smilesInput(smiles)).text;

describe("everyday names that gave another compound", () => {
  it.each([
    // (the ketone, not the ketene or the aldehyde a chain's end would make of it)
    ["butenone", "C=CC(C)=O"],
    // (an ester of a compound that has no nitrogen to be a base with)
    ["lupeol acetate", "C1C[C@@H](C([C@@H]2CC[C@@]3([C@@H]([C@@]12C)CC[C@H]1[C@]3(CC[C@@]2([C@@H]1[C@H](C(=C)C)CC2)C)C)C)(C)C)OC(=O)C"],
  ])("%s", (name, smiles) => expect(first(name)).toBe(same(smiles)));

  // P-66.6.1.1.3: the carbon of "al" is the chain's own; P-16.5.1.1: a compound substituent has its brackets.
  it.each(["cyclopentanal", "5-ethylfuran-2-al", "aminothiourea"])("%s is not read as another compound", (name) => expect(all(name)).toEqual([]));

  // P-23.2.2: norbornane is bicyclo[2.2.1]heptane with its numbers; the double bond's place before the word is the older form (P-31.1.4.2.4 has it after).
  it.each([
    ["2-norbornene", "C1=CC2CCC1C2"],
    ["norborn-2-ene", "C1=CC2CCC1C2"],
    ["5-norbornen-2-ol", "OC1CC2C=CC1C2"],
    ["2-norbornen-5-ol", "OC1CC2C=CC1C2"],
    ["5-norbornene-2-carboxylic acid", "OC(=O)C1CC2C=CC1C2"],
    ["5-vinyl-2-norbornene", "C=CC1CC2C=CC1C2"],
    ["2,5-norbornadiene", "C1=CC2C=CC1C2"],
    ["norbornene", "C1=CC2CCC1C2"],
    ["norbornadiene", "C1=CC2C=CC1C2"],
    ["2-norbornanone", "O=C1CC2CCC1C2"],
  ])("%s", (name, smiles) => expect(all(name).map((r) => r.identity)).toEqual([same(smiles)]));

  // P-66.6.1, P-64.2.2.1: C=O at the end of a chain is an aldehyde's, of two carbons as of four; with the other group on it, it is a ketone.
  it.each(["ethanone", "ethan-1-one", "2-phenylethanone", "2-chloroethanone", "2-butenone", "propan-1-one"])("%s is no ketone", (name) => expect(all(name)).toEqual([]));
  it.each([
    ["acetophenone", "CC(=O)c1ccccc1"],
    ["1-phenylethanone", "CC(=O)c1ccccc1"],
    ["phenylethanone", "CC(=O)c1ccccc1"],
    ["2-chloro-1-phenylethan-1-one", "ClCC(=O)c1ccccc1"],
    ["1,1'-(1,4-phenylene)bis(ethan-1-one)", "CC(=O)c1ccc(cc1)C(C)=O"],
    ["1,1'-(1,4-phenylene)bis(propan-1-one)", "CCC(=O)c1ccc(cc1)C(=O)CC"],
    ["diphenylmethanone", "O=C(c1ccccc1)c1ccccc1"],
    ["ethenone", "C=C=O"],
  ])("%s", (name, smiles) => expect(all(name).map((r) => r.identity)).toEqual([same(smiles)]));

  // P-101.1, P-31.1.4.3.4: a carotenoid's or a retinoid's word is all-trans where the name says nothing, and what the name says goes before it;
  // places from the end groups inwards, 15 and 15' in the middle. Written from the one end to the other, the turned bond alone cis.
  it.each([
    ["(13Z)-lycopene", "CC(C)=CCC/C(C)=C/C=C/C(C)=C/C=C/C(C)=C\\C=C\\C=C(/C)\\C=C\\C=C(/C)\\C=C\\C=C(/C)CCC=C(C)C"],
    ["(13Z)-beta-carotene", "CC1=C(C(C)(C)CCC1)/C=C/C(C)=C/C=C/C(C)=C\\C=C\\C=C(/C)\\C=C\\C=C(/C)\\C=C\\C1=C(C)CCCC1(C)C"],
    ["(13Z)-retinol", "OC/C=C(/C)\\C=C\\C=C(/C)\\C=C\\C1=C(C)CCCC1(C)C"],
  ])("%s", (name, smiles) => expect(all(name).map((r) => r.identity)).toEqual([same(smiles)]));
  it("leaves a word that says its double bond itself as it is", () => expect(all("(Z)-fumaric acid")).toEqual([]));
});

describe("names that say one compound and gave another", () => {
  it.each([
    // P-28.2.1, P-29.2: two rings named as "ylidene" have a double bond between them
    ["1,1'-bi(cyclohexylidene)", "C1CCCCC1=C1CCCCC1"],
    ["1,1'-bi(cyclohexyl)", "C1CCCCC1C1CCCCC1"],
    // P-21.2.3.1: the element named first is at both ends of the chain
    ["tetrasiloxane", "[SiH3]O[SiH2]O[SiH2]O[SiH3]"],
    ["trisilazane", "[SiH3]N[SiH2]N[SiH3]"],
    ["1,1,1,3,3,3-hexamethyldisilathiane", "C[Si](C)(C)S[Si](C)(C)C"],
    ["1,1,1,3,5,5,5-heptamethyltrisiloxane", "C[Si](C)(C)O[SiH](C)O[Si](C)(C)C"],
    // (the phosphate of vitamin B6 is on the CH2OH at C5)
    ["pyridoxine phosphate", "Cc1ncc(COP(=O)(O)O)c(CO)c1O"],
    ["pyridoxamine 5'-phosphate", "Cc1ncc(COP(=O)(O)O)c(CN)c1O"],
    ["pyridoxal 5-phosphate", "Cc1ncc(COP(=O)(O)O)c(C=O)c1O"],
    ["pyridoxal phosphate monohydrate", "Cc1ncc(COP(=O)(O)O)c(C=O)c1O.O"],
    // P-106.1: two phosphorus atoms at each place
    ["cytidine 3',5'-bis(diphosphate)", "O=C1N=C(N)C=CN1[C@@H]1O[C@H](COP(=O)(O)OP(=O)(O)O)[C@@H](OP(=O)(O)OP(=O)(O)O)[C@H]1O"],
    ["6-propylthiouracil", "CCCC1=CC(=O)NC(=S)N1"],
    ["methylthiouracil", "CC1=CC(=O)NC(=S)N1"],
    ["thioanisole", "CSc1ccccc1"],
    ["4-ethylthioanisole", "CSc1ccc(CC)cc1"],
    ["3-hydroxythioanisole", "CSc1cccc(O)c1"],
    ["4-(ethylthio)anisole", "COc1ccc(SCC)cc1"],
    ["Se-methyl-L-selenocysteine", "N[C@@H](C[Se]C)C(=O)O"],
    ["dithianon", "N#CC1=C(C#N)SC2=C(S1)C(=O)c1ccccc1C2=O"],
    // Carotenoid rule 5 (1974): place 1 has the two methyls, and 3 is a CH2
    ["3-hydroxylycopene", "CC(C)=CC(O)C/C(C)=C/C=C/C(C)=C/C=C/C(C)=C/C=C/C=C(C)/C=C/C=C(C)/C=C/C=C(C)/CCC=C(C)C"],
  ])("%s", (name, smiles) => expect(first(name)).toBe(same(smiles)));

  // P-66.6.1.1.1: a C=O at the end of a chain is an aldehyde, and no "one"
  it.each(["2-butenone", "heptan-1-one", "pentane-1,2-dione", "propenone"])("%s has no ketone", (name) => expect(first(name)).toMatch(/end of a chain/));
  it.each([
    ["prop-1-en-1-one", "CC=C=O"],
    ["1-phenylheptan-1-one", "CCCCCCC(=O)c1ccccc1"],
    ["diphenylmethanone", "O=C(c1ccccc1)c1ccccc1"],
    // (a lactone's, with a group beside it whose place is left open)
    ["2-[(4Z)-undecenyl]-4,5-dihydro-1,3-oxazol-5-one", "O=C1CN=C(CC/C=C\\CCCCCCC)O1"],
  ])("%s keeps its one", (name, smiles) => expect(first(name)).toBe(same(smiles)));

  it.each(["11alpha-hydroxycorticosterone", "11beta-hydroxycortisol", "3-hydroxycholesterol", "3-hydroxycholic acid", "17-methoxyestradiol"])("%s puts no second oxygen on a carbon", (name) => expect(first(name)).toMatch(/already has a hydroxy group at/));
  it.each([
    ["3-sulfocholic acid", "3alpha-(sulfooxy)-7alpha,12alpha-dihydroxy-5beta-cholan-24-oic acid"],
    ["6beta-hydroxydeoxycorticosterone", "6beta,21-dihydroxypregn-4-ene-3,20-dione"],
    ["17-methyltestosterone", "17beta-hydroxy-17alpha-methylandrost-4-en-3-one"],
    ["abiraterone acetate", "17-(pyridin-3-yl)androsta-5,16-dien-3beta-yl acetate"],
    ["alpha-tocopherol succinate", "4-({(2R)-2,5,7,8-tetramethyl-2-[(4R,8R)-4,8,12-trimethyltridecyl]-3,4-dihydro-2H-1-benzopyran-6-yl}oxy)-4-oxobutanoic acid"],
  ])("%s is %s", (name, as) => expect(first(name)).toBe(first(as)));

  it("puts nothing on the places of lycopene that hold no hydrogen", () => expect(all("1-hydroxylycopene")).toEqual([]));
  it("says no one compound for dithianone", () => expect(all("dithianone")).toEqual([]));

  // P-65.6.2.1: a cation and an anion are a salt; the ester of choline is the other meaning
  it.each([
    ["choline butyrate", "OCC[N+](C)(C)C.CCCC(=O)[O-]", "CCCC(=O)OCC[N+](C)(C)C"],
    ["choline phosphate", "OCC[N+](C)(C)C.OCC[N+](C)(C)C.OCC[N+](C)(C)C.[O-]P(=O)([O-])[O-]", "C[N+](C)(C)CCOP(=O)(O)[O-]"],
  ])("%s is the salt, then the ester", (name, salt, ester) => expect(all(name).map((r) => r.identity)).toEqual([same(salt), same(ester)]));
});
