/**
 * Stereoisomers counted against numbers worked out by hand, each beside its structure: from the places that can go two ways, the forms
 * that are one compound by symmetry, and what a ring system cannot take. Of each, every stereoisomer given back is one when it is
 * counted itself, and no two are one compound.
 */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../layout/smilesInput";
import { identityText, type IdentityInput } from "./identity";
import { isomersOf, isomersOfGroups, NOT_COUNTED_TIED, openDeciding } from "./isomers";

const read = (smiles: string) => smilesInput(smiles) as unknown as IdentityInput;
const counted = (g: IdentityInput) => {
  const found = isomersOf(g);
  if (!("isomers" in found)) throw new Error(JSON.stringify(found));
  return found;
};

const KNOWN: [kind: string, list: [name: string, smiles: string, count: number, how: string][]][] = [
  ["centres alone and together", [
    ["butan-2-ol", "CCC(C)O", 2, "R, S"],
    ["isobutanol", "CC(C)CO", 1, "two methyls alike"],
    ["tartaric acid", "OC(=O)C(O)C(O)C(=O)O", 3, "a pair and a meso form"],
    ["threonine", "CC(O)C(N)C(=O)O", 4, "2 x 2, ends unlike"],
    ["pentane-2,3,4-triol", "CC(O)C(O)C(O)C", 4, "two meso forms, C3 deciding between them, and a pair"],
    ["glucose, open", "OCC(O)C(O)C(O)C(O)C=O", 16, "2^4"],
    ["methyl phenyl sulfoxide", "CS(=O)c1ccccc1", 2, "S with its lone pair"],
  ]],
  ["rings", [
    ["methylcyclohexane", "CC1CCCCC1", 1, "both ways round the ring alike"],
    ["1,2-dimethylcyclohexane", "CC1CCCCC1C", 3, "cis meso, trans a pair"],
    ["1,3-dimethylcyclohexane", "CC1CCCC(C)C1", 3, "cis meso, trans a pair"],
    ["1,4-dimethylcyclohexane", "CC1CCC(C)CC1", 2, "cis and trans, both achiral"],
    ["1,3-dimethylcyclobutane", "CC1CC(C)C1", 2, "cis and trans"],
    ["1,3,5-trimethylcyclohexane", "CC1CC(C)CC(C)C1", 2, "all cis, or one across"],
    ["inositol", "OC1C(O)C(O)C(O)C(O)C1O", 9, "seven achiral and a pair"],
    ["decalin", "C1CCC2CCCCC2C1", 2, "cis and trans"],
    ["hydrindane", "C1CCC2CCCC2C1", 3, "cis meso; trans, its rings unlike, a pair"],
    ["bicyclo[3.1.0]hexane", "C1CC2CC2C1", 1, "cis alone"],
  ]],
  ["double bonds, and places of two kinds", [
    ["pent-2-ene", "CCC=CC", 2, "E, Z"],
    ["cyclohexene", "C1CCC=CC1", 1, "Z alone in a ring of six"],
    ["cyclooctene", "C1CCCC=CCC1", 2, "Z and E, the axis E has in space not counted"],
    ["hexa-2,4-diene", "CC=CC=CC", 3, "EE, ZZ, EZ"],
    ["pent-3-en-2-ol", "CC=CC(C)O", 4, "2 x 2"],
    ["cyclodeca-1,6-diene", "C1CC=CCCCC=CC1", 3, "ZZ, EE, EZ"],
  ]],
  ["axes and runs", [
    ["penta-2,3-diene", "CC=C=CC", 2, "an axis, two hands"],
    ["hexa-2,3,4-triene", "CC=C=C=CC", 2, "cis, trans in one plane"],
    ["hexa-3,4-dien-2-ol", "CC(O)C=C=CC", 4, "axis x centre"],
    ["2-methylpenta-2,3-diene", "CC=C=C(C)C", 1, "two methyls alike on one end"],
  ]],
  ["cages of norbornane's kind", [
    ["norbornane", "C1CC2CCC1C2", 1, "bridgeheads out, out"],
    ["norbornan-2-ol", "OC1CC2CCC1C2", 4, "exo and endo, each a pair"],
    ["camphor", "CC1(C)C2CCC1(C)C(=O)C2", 2, "a pair"],
    ["norbornane-2,3-diol", "OC1C2CCC(C2)C1O", 4, "exo,exo and endo,endo achiral, exo,endo a pair"],
    ["norbornene oxide", "C1CC2CC1C1OC21", 2, "the epoxide exo or endo"],
    ["5-methylnorbornene oxide", "CC1CC2CC1C1OC21", 8, "epoxide, methyl, and the hand of the whole"],
    ["2,3-epiminonorbornane", "C1CC2CC1C1NC21", 2, "the N-H turning over: exo, endo"],
    ["norbornane-2,3-dicarboxylic anhydride", "O=C1OC(=O)C2C1C1CCC2C1", 2, "exo and endo, never trans"],
    ["dicyclopentadiene", "C1C=CC2C1C1CC2C=C1", 4, "exo and endo, each a pair, never trans"],
    ["norbornane with a cyclobutane on C2-C3", "C1CC2CC1C1CCC21", 2, "exo and endo"],
    ["norbornane and norbornene fused", "C1CC2CC1C1C3CC(C=C3)C21", 4, "each cage exo or endo to the ring between"],
    ["alpha-pinene", "CC1=CCC2CC1C2(C)C", 2, "a pair"],
    ["alpha-pinene oxide", "CC1(C)C2CC1C1(C)OC1C2", 4, "the epoxide on either face, each a pair"],
    ["scopine", "CN1C2CC(O)CC1C1OC21", 4, "the hydroxy and the epoxide, each on either side, all achiral"],
    ["bicyclo[2.2.2]octene oxide", "C1CC2CCC1C1OC21", 1, "both faces alike, never trans"],
    ["bicyclo[3.3.1]non-1-ene", "C1CC2=CCCC(C1)C2", 2, "a pair: its other bridgehead a centre by itself"],
  ]],
  ["cages of adamantane's kind", [
    ["adamantane", "C1C2CC3CC1CC(C2)C3", 1, "four bridgeheads, one place"],
    ["1-methyladamantan-2-ol", "CC12CC3CC(CC(C3)C1O)C2", 2, "a pair"],
    ["5-fluoroadamantan-2-ol", "OC1C2CC3CC1CC(F)(C3)C2", 2, "the hydroxy toward the F or away"],
    ["homoadamantane", "C1CC2CC3CC1CC(C2)C3", 1, "its bridgeheads all out"],
    ["twistane", "C1CC2CC3CCC2CC13", 2, "a pair"],
    ["cubane", "C12C3C4C1C5C2C3C45", 1, ""],
    ["quinuclidin-3-ol", "OC1CN2CCC1CC2", 2, "a pair"],
    ["Troeger's base", "Cc1ccc2c(c1)CN1CN2Cc2cc(C)ccc21", 2, "two N, one place: a pair"],
  ]],
  ["small rings side by side", [
    ["[3]-ladderane", "C1CC2C1C1CCC21", 2, "syn and anti"],
    ["[4]-ladderane", "C1CC2C1C1C2C2CCC21", 3, "syn,syn; anti,anti; syn,anti, the same read from either end"],
  ]],
];

describe.each(KNOWN)("%s", (_, list) => {
  it.each(list)("%s", (_name, smiles, count) => {
    const { isomers, complete } = counted(read(smiles));
    expect(isomers).toHaveLength(count);
    expect(complete).toBe(true);
    // (each is one, itself, when it is counted; and which places decide is told the same without the count)
    for (const i of isomers) expect(counted(i.input).isomers.map((x) => x.text)).toEqual([i.text]);
    const deciding = openDeciding(read(smiles))!;
    expect(deciding.atoms.length + deciding.bonds.length + deciding.runs.length > 0).toBe(count > 1);
  });
});

describe("what a ring system cannot take, and what is not known", () => {
  it("is left out, saying which", () => {
    expect(counted(read("CCC(C)O")).leftOut).toEqual([]);
    expect(counted(read("OC1CC2CCC1C2")).leftOut).toEqual(["a bridgehead turned into its cage"]);
    expect(counted(read("O=C1OC(=O)C2C1C1CCC2C1")).leftOut).toEqual(["a bridgehead turned into its cage", "a small ring joined trans"]);
  });

  it("given, is not counted: an anhydride drawn trans on norbornane", () => {
    const marked = (a: string, b: string) => isomersOf(read(`O=C1OC(=O)[C${a}H]2[C${b}H]1C1CCC2C1`));
    const said = [["@", "@"], ["@", "@@"], ["@@", "@"], ["@@", "@@"]].map(([a, b]) => marked(a, b)).map((x) => ("isomers" in x ? x.isomers.length : "notCounted" in x ? x.notCounted : x));
    expect(said.filter((x) => x === NOT_COUNTED_TIED)).toHaveLength(2);
    expect(said.filter((x) => x === 2)).toHaveLength(2);
  });

  it("cyclohexene oxide: cis, and its trans pair kept, said not to be known to hold; the hydrocarbon's trans pair kept, nothing said", () => {
    const oxide = counted(read("C1CCC2OC2C1")).isomers;
    expect(oxide.map((i) => i.unsure?.[0] ?? "").sort()).toEqual(["", "a ring of three joined trans to a ring of six", "a ring of three joined trans to a ring of six"]);
    const cis = oxide.find((i) => !i.unsure)!;
    expect(cis.text).toBe(identityText(read("C1CC[C@H]2O[C@H]2C1")) === cis.text ? cis.text : identityText(read("C1CC[C@@H]2O[C@H]2C1")));
    expect(counted(read("C1CCC2CC2C1")).isomers.map((i) => i.unsure)).toEqual([undefined, undefined, undefined]);
  });
});

describe("AND and OR groups, each turned as one", () => {
  const ways = (smiles: string, groups: number[][]) => {
    const found = isomersOfGroups(read(smiles), groups);
    if (!("ways" in found)) throw new Error(JSON.stringify(found));
    return found.ways;
  };
  const compounds = (smiles: string, groups: number[][]) => new Set(ways(smiles, groups).flatMap((w) => w.isomers.map((i) => i.text))).size;
  // (atoms by their places in the SMILES)
  it("one group of one centre: two; of two, both turned together: two, never four", () => {
    expect(compounds("CC[C@H](C)O", [[2]])).toBe(2);
    expect(compounds("C[C@H](O)[C@H](N)C(=O)O", [[1, 3]])).toBe(2);
  });

  it("two groups: four; one group and a centre outside it as drawn: two", () => {
    expect(compounds("C[C@H](O)[C@H](N)C(=O)O", [[1], [3]])).toBe(4);
    expect(compounds("C[C@H](O)[C@H](N)C(=O)O", [[1]])).toBe(2);
  });

  it("a meso form's two centres, one group: the two ways are one compound", () => {
    const meso = ["OC(=O)[C@H](O)[C@H](O)C(=O)O", "OC(=O)[C@H](O)[C@@H](O)C(=O)O"].map((s) => compounds(s, [[3, 5]])).sort();
    expect(meso).toEqual([1, 2]);
  });

  it("a group and a double bond left open: each way twice", () => {
    expect(ways("CC=C[C@H](C)O", [[3]]).map((w) => [w.turned, w.isomers.length])).toEqual([[[], 2], [[0], 2]]);
  });

  it("three groups: eight ways, the first group the lowest bit; past the most, how many", () => {
    expect(ways("O[C@H](C)C[C@H](O)CC[C@H](N)C", [[1], [4], [8]]).map((w) => w.turned)).toEqual([[], [0], [1], [0, 1], [2], [0, 2], [1, 2], [0, 1, 2]]);
    expect(isomersOfGroups(read("O[C@H](C)C[C@H](O)CC[C@H](N)C"), [[1], [4], [8]], 4)).toEqual({ tooMany: 8 });
  });

  it("camphor's bridgeheads in one group: a pair; in two, turned one alone, a form its rings cannot take: none of it, and why", () => {
    const camphor = ["CC1(C)[C@H]2CC[C@@]1(C)C(=O)C2", "CC1(C)[C@H]2CC[C@]1(C)C(=O)C2"].find((s) => "isomers" in isomersOf(read(s)))!;
    expect(compounds(camphor, [[3, 6]])).toBe(2);
    expect(ways(camphor, [[3], [6]]).map((w) => [w.isomers.length, w.why])).toEqual([[1, undefined], [0, NOT_COUNTED_TIED], [0, NOT_COUNTED_TIED], [1, undefined]]);
  });
});
