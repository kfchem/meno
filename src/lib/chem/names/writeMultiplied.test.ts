/** Two or more parents all alike about one group: each name by hand from P-15.3 and P-51.3 before it was asked. */
import { describe, expect, test } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";
import { writeName } from "./write";

const named = (s: string) => writeName(fromSmiles(s) as never);

describe("a simple group between two parents (P-15.3.1.2.1)", () => {
  test.each([
    ["P-62.2.5", "Nc1ccc(Cc2ccc(N)cc2)cc1", "4,4'-methylenedianiline"],
    ["P-15.3.0", "OC(=O)c1ccc(Oc2ccc(C(=O)O)cc2)cc1", "4,4'-oxydibenzoic acid"],
    ["P-15.3.1.1 (a)", "c1ccc(Oc2ccccc2)cc1", "1,1'-oxydibenzene"],
    ["P-15.3.2.1", "c1ccc(OOc2ccccc2)cc1", "1,1'-peroxydibenzene"],
    ["P-15.3.2.1", "OCCSCCO", "2,2'-sulfanediyldi(ethan-1-ol)"],
    ["P-15.3.1.2.1.1", "OC(=O)CCSSCCC(=O)O", "3,3'-disulfanediyldipropanoic acid"],
    ["P-15.3.1.2.1.1", "Nc1ccc(S(=O)(=O)c2ccc(N)cc2)cc1", "4,4'-sulfonyldianiline"],
    ["P-15.3.1.1", "c1ccc(CCc2ccccc2)cc1", "1,1'-(ethane-1,2-diyl)dibenzene"],
    ["P-68.3.1.3.2.1", "OC(=O)c1ccc(N=Nc2ccc(C(=O)O)cc2)cc1", "4,4'-diazenediyldibenzoic acid"],
    ["P-15.3.1.2.1.2", "OCCN(C)CCO", "2,2'-(methylazanediyl)di(ethan-1-ol)"],
    ["P-15.3.1.2.1.2", "CC(C)(c1ccc(O)cc1)c1ccc(O)cc1", "4,4'-(propane-2,2-diyl)diphenol"],
    ["P-15.3.2.2.1", "O=C(NCCNC(=O)c1ccccc1)c1ccccc1", "N,N'-(ethane-1,2-diyl)dibenzamide"],
    ["P-15.3.2.4.1", "Brc1ccc(Oc2ccc(Br)cc2)cc1", "1,1'-oxybis(4-bromobenzene)"],
    ["P-15.3.2.4.1", "OC(=O)c1ccc(Cc2ccc(C(=O)O)c(Cl)c2)cc1Cl", "4,4'-methylenebis(2-chlorobenzoic acid)"],
    ["P-15.3.2.3", "[SiH3]CC[SiH3]", "(ethane-1,2-diyl)bis(silane)"],
    ["P-15.3.2.1", "C1CCCCCN(CCCCC1)CN1CCCCCCCCCCC1", "1,1'-methylenebis(1-azacyclododecane)"],
    ["P-15.3.1.3", "C1CN(CCN2CCOCC2)CCO1", "4,4'-(ethane-1,2-diyl)dimorpholine"],
  ])("%s: %s is %s", (_, s, name) => expect(named(s)).toEqual({ name, preferred: true }));
});

describe("a middle of several parts, from its centre out (P-15.3.1.2.2)", () => {
  test.each([
    ["P-51.3.1", "OC(=O)COCCOCC(=O)O", "2,2'-[ethane-1,2-diylbis(oxy)]diacetic acid"],
    ["P-15.3.1.2.2.1", "c1ccc(COCc2ccccc2)cc1", "1,1'-[oxybis(methylene)]dibenzene"],
    ["P-51.3.1", "OC(=O)c1ccc(OCCOCCOc2ccc(C(=O)O)cc2)cc1", "4,4'-[oxybis(ethane-2,1-diyloxy)]dibenzoic acid"],
    ["P-15.3.1.2.2.1", "OC(=O)c1ccc(NC(=O)Nc2ccc(C(=O)O)cc2)cc1", "4,4'-[carbonylbis(azanediyl)]dibenzoic acid"],
    ["P-51.3.2.1", "c1ccc(Oc2ccc(Oc3ccccc3)cc2)cc1", "1,1'-[1,4-phenylenebis(oxy)]dibenzene"],
  ])("%s: %s is %s", (_, s, name) => expect(named(s)).toEqual({ name, preferred: true }));
  test("a phane's name may come first with four rings in a row (P-51.3.2)", () =>
    expect(named("Nc1ccc(Oc2ccc(Cc3ccc(Oc4ccc(N)cc4)cc3)cc2)cc1")).toEqual({ name: "4,4'-[methylenebis(4,1-phenyleneoxy)]dianiline", preferred: false }));
});

describe("three and four parents about one centre (P-15.3.2.1, P-51.3.2.1)", () => {
  test.each([
    ["OCCN(CCO)CCO", "2,2',2''-nitrilotri(ethan-1-ol)"],
    ["c1ccc(C(c2ccccc2)c2ccccc2)cc1", "1,1',1''-methanetriyltribenzene"],
    ["c1ccc(C(c2ccccc2)(c2ccccc2)c2ccccc2)cc1", "1,1',1'',1'''-methanetetrayltetrabenzene"],
  ])("%s is %s", (s, name) => expect(named(s)).toEqual({ name, preferred: true }));
});

test.each([
  // (the link as low as it can be, before the other groups, P-15.3.1.3; an amino acid has a name of its own, P-103.1; acetic acid's place beside a group)
  ["Nc1cc(Cc2ccc(Br)c(N)c2)ccc1Br", "3,3'-methylenebis(6-bromoaniline)"],
  ["OC(=O)CN(CC(=O)O)CC(=O)O", "2,2',2''-nitrilotriacetic acid"],
  ["OC(=O)C(Cl)OC(Cl)C(=O)O", "2,2'-oxybis(chloroacetic acid)"],
  ["Oc1ccc(/C=C/c2ccc(O)cc2)cc1", "4,4'-[(1E)-ethene-1,2-diyl]diphenol"],
])("%s is %s, not said to be preferred", (s, name) => expect(named(s)).toEqual({ name, preferred: false }));

test.each([
  // (chains of carbon, P-15.3.4.2; unlike places, P-51.3.3; an unsymmetrical middle, P-15.3.4.1.1; the class that comes first is in the middle)
  ["CCCOCCC", "1-propoxypropane"],
  ["Nc1ccc(Cc2cccc(N)c2)cc1", "3-[(4-aminophenyl)methyl]aniline"],
  ["Oc1ccc(CNc2ccc(O)cc2)cc1", "4-[(4-hydroxyanilino)methyl]phenol"],
  ["O=C(c1ccccc1)c1ccccc1", "diphenylmethanone"],
])("%s is not multiplied: %s", (s, name) => expect(named(s)).toHaveProperty("name", name));

test("a group of the principal class in the middle too is not settled: no multiplied name is said to be preferred (P-51.3.2)", () =>
  expect(named("OC(=O)CN(c1ccc(C(=O)O)cc1)c1ccc(C(=O)O)cc1")).toHaveProperty("preferred", false));

test("every one of them is read back to its structure", () => {
  for (const s of ["OC(=O)COCCOCC(=O)O", "OCCN(CCO)CCO", "Nc1cc(Cc2ccc(Br)c(N)c2)ccc1Br"]) {
    const w = named(s), r = "name" in w ? readName(w.name) : null;
    expect(r && "readings" in r && r.readings.map((x) => x.identity)).toEqual([identity(fromSmiles(s) as never).text]);
  }
});

describe("like parents about any group with a place for each (P-15.3.3.1, P-51.3.2.1)", () => {
  test.each([
    ["P-15.3.3.1, parts on unlike atoms of the middle", "CC(Cc1ccc(O)cc1)c1ccc(O)cc1", "4,4'-(propane-1,2-diyl)diphenol"],
    ["P-15.3.3.2.1, three before two", "Nc1ccc(CCC(c2ccc(N)cc2)c2ccc(N)cc2)cc1", "4,4',4''-(propane-1,1,3-triyl)trianiline"],
    ["P-15.3.2.2.2, the place of the nitrogen's group", "Nc1cccc(NCCNc2cccc(N)c2)c1", "N1,N1'-(ethane-1,2-diyl)di(benzene-1,3-diamine)"],
    ["P-15.3.1.2.1.2, an atom of phosphorus", "OC(=O)c1ccc(P(c2ccc(C(=O)O)cc2)c2ccc(C(=O)O)cc2)cc1", "4,4',4''-phosphanetriyltribenzoic acid"],
    ["P-15.3.1.2.1.2, an atom of silicon with groups", "Oc1ccc([Si](C)(C)c2ccc(O)cc2)cc1", "4,4'-(dimethylsilanediyl)diphenol"],
    ["P-15.3.1.1 (b), P-44.1.2, like hydrides about one of their own", "[SiH3]C[SiH2]C[SiH3]", "[silanediylbis(methylene)]bis(silane)"],
    ["P-45.6.2, a hand in each part", "CC[C@@H](C)c1ccc(Cc2ccc([C@H](C)CC)cc2)cc1", null],
  ] as [string, string, string | null][])("%s: %s is %s", (_, s, name) => expect(named(s)).toMatchObject({ name: name ?? expect.stringMatching(/^1,1'-methylenebis\{4-\[\(2[RS]\)-butan-2-yl\]benzene\}$/) }));
});

test("an acyl group and its chain said as two parts of an arm are not said to be preferred (P-65.1.7)", () =>
  expect(named("OC(=O)c1ccc(CC(=O)OCCOC(=O)Cc2ccc(C(=O)O)cc2)cc1")).toHaveProperty("preferred", false));

describe("parts in pairs on like N at the ends of the group between (P-15.3.2.1)", () => {
  test.each([
    ["OC(=O)CN(CC(=O)O)CCCN(CC(=O)O)CC(=O)O", "2,2',2'',2'''-(propane-1,3-diyldinitrilo)tetraacetic acid"],
    ["OC(=O)CN(CC(=O)O)c1ccccc1N(CC(=O)O)CC(=O)O", "2,2',2'',2'''-(1,2-phenylenedinitrilo)tetraacetic acid"],
    // (a middle of two words is in brackets whatever they are)
    ["OC(=O)CN(CC(=O)O)CN(CC(=O)O)CC(=O)O", "2,2',2'',2'''-(methylenedinitrilo)tetraacetic acid"],
    ["OCCCN(CCCO)CCN(CCCO)CCCO", "3,3',3'',3'''-(ethane-1,2-diyldinitrilo)tetra(propan-1-ol)"],
    // (the arms are counted, not the parts they hold)
    ["OC(=O)CN(CC(=O)O)CCOCCN(CC(=O)O)CC(=O)O", "2,2',2'',2'''-[oxybis(ethane-2,1-diylnitrilo)]tetraacetic acid"],
    // (three alike and one that is not)
    ["OC(=O)CN(CC(=O)O)CCN(CC(=O)O)CCO", "2,2'-({2-[(carboxymethyl)(2-hydroxyethyl)amino]ethyl}azanediyl)diacetic acid"],
  ])("%s is %s, and not said to be preferred", (smiles, name) => expect(named(smiles)).toEqual({ name, preferred: false }));
});
