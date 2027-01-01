// Isotopes read in names (P-82, P-83): each name made by the rule, its structure worked out by hand.
import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { readSmiles } from "../smiles";
import { isotopesAt } from "./isotopes";
import { readName } from "./read";

const of = (smiles: string) => {
  const s = readSmiles(smiles);
  return identity({
    atoms: s.atoms.map((a, i) => ({ el: a.el, hs: s.hydrogens[i], ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}), ...(a.tetra ? { tetra: a.tetra } : {}) })),
    bonds: s.bonds.map((b, i) => ({ a: b.a1, b: b.a2, order: s.orders[i], ...(b.cisTrans ? { stereo: { refs: b.cisTrans.refs, cis: b.cisTrans.cis } } : {}) })),
  } as never).text;
};
const read = (name: string) => {
  const r = readName(name);
  if ("stopped" in r) return [r.stopped.said];
  for (const x of r.readings) expect(of(x.smiles.split(" ")[0]), `${name}: ${x.smiles}`).toBe(x.identity);
  return r.readings.map((x) => x.identity);
};

describe("isotopes before the part that holds them (P-82.2.1)", () => {
  it.each([
    ["(2H3)methanol", "[2H]C([2H])([2H])O"],
    ["(2H4)methanol", "[2H]C([2H])([2H])O[2H]"],
    ["(1,1-2H2)ethanol", "[2H]C([2H])(O)C"],
    ["(1,1-2H2)ethan-1-ol", "[2H]C([2H])(O)C"],
    ["(2-2H1)ethan-1-ol", "[2H]CCO"],
    ["(2-13C)acetic acid", "[13CH3]C(=O)O"],
    ["(1-14C)acetic acid", "C[14C](=O)O"],
    ["(1,4-13C2)succinic acid", "O[13C](=O)CC[13C](O)=O"],
    ["(13C2)acetic acid", "[13CH3][13C](=O)O"],
    ["(2H3)methoxybenzene", "[2H]C([2H])([2H])Oc1ccccc1"],
    ["1-phenyl(1,2-13C2)ethan-1-one", "[13CH3][13C](=O)c1ccccc1"],
    ["1-(13C)methyl(2-13C)benzene", "[13CH3]c1[13cH]cccc1"],
    ["1,2-di[(13C)methyl]benzene", "[13CH3]c1c([13CH3])cccc1"],
    ["2-(2H3)methylpyridine", "[2H]C([2H])([2H])c1ccccn1"],
    ["4-chloro(2,3,5,6-2H4)phenol", "Clc1c([2H])c([2H])c(O)c([2H])c1[2H]"],
    ["(2H5)phenylmethanol", "[2H]c1c([2H])c([2H])c(CO)c([2H])c1[2H]"],
    ["(2H6)benzene", "[2H]c1c([2H])c([2H])c([2H])c([2H])c1[2H]"],
    ["[13C6]benzene", "[13cH]1[13cH][13cH][13cH][13cH][13cH]1"],
    ["(2,4-2H2,15N)pyridine", "[2H]c1cc([2H])[15n]cc1"],
    ["1-[18F]fluoro-4-nitrobenzene", "[18F]c1ccc(cc1)[N+](=O)[O-]"],
    ["[11C]methyl acetate", "[11CH3]OC(C)=O"],
    ["ethyl (2-14C)propanoate", "CCOC(=O)[14CH2]C"],
    ["sodium (14C)formate", "[Na+].[O-][14CH]=O"],
    ["(N-2H)acetamide", "CC(=O)N[2H]"],
    ["(N,N-2H2)aniline", "[2H]N([2H])c1ccccc1"],
    ["(O-2H)acetic acid", "CC(=O)O[2H]"],
    ["N-[7-(131I)iodo-9H-fluoren-2-yl]acetamide", "CC(=O)Nc1ccc2c(c1)Cc1cc([131I])ccc12"],
  ])("%s", (name, smiles) => expect(read(name)).toEqual([of(smiles)]));

  it("one that could be in several places is each of them, and with too many refused", () => {
    expect(read("(2H)pyridine").sort()).toEqual(["[2H]c1ccccn1", "[2H]c1cccnc1", "[2H]c1ccncc1"].map(of).sort());
    expect(read("(13C4)decane")).toEqual(["The name does not say where \"13C\" is."]);
    expect(read("(2H7)benzene")[0]).toMatch(/not as many places/);
    expect(read("(5-2H)butane")[0]).toMatch(/Locant 5 is not on/);
  });

  it("the nearest part holds them, and the whole only where that cannot", () => {
    expect(read("(2H3)methylbenzene")).toEqual([of("[2H]C([2H])([2H])c1ccccc1")]);
    expect(read("(2H5)methylamine")).toEqual([of("[2H]C([2H])([2H])N([2H])[2H]")]);
  });
});

describe("isotopes before an ending, of its own atoms (P-82.2.1, P-82.6.1.1)", () => {
  it.each([
    ["propan(2H)ol", null],
    ["ethan(2H)ol", "CCO[2H]"],
    ["methan(2H,18O)ol", "C[18O][2H]"],
    ["(1-2H1)propan-1-(2H)ol", "[2H]C(O[2H])CC"],
    ["cyclohexan-1-(18O)ol", "[18OH]C1CCCCC1"],
    ["(1-14C)butan(3H)oic acid", "[3H]O[14C](=O)CCC"],
    ["cyclopentane(2H)carboxylic acid", "[2H]OC(=O)C1CCCC1"],
    ["benzene(13C)carbonitrile", "N#[13C]c1ccccc1"],
    ["cyclopentane-1,1-di[(14C)carboxylic acid]", "O[14C](=O)C1([14C](=O)O)CCCC1"],
  ])("%s", (name, smiles) => expect(read(name)).toEqual(smiles ? [of(smiles)] : read("propan-1-(2H)ol").concat(read("propan-2-(2H)ol"))));
});

describe("isotopes and configuration (P-82.4)", () => {
  // (each hand worked out from the order its groups have with the isotope: O, C, 2H, H)
  it.each([
    ["(1R)-(1-2H1)ethan-1-ol", "C[C@H](O)[2H]"],
    ["(2S)-(2-2H)butan-2-ol", "CC[C@](C)(O)[2H]"],
    ["(2S)-2-amino(3,3,3-2H3)propanoic acid", "[2H]C([2H])([2H])[C@H](N)C(=O)O"],
    ["L-(3,3,3-2H3)alanine", "[2H]C([2H])([2H])[C@H](N)C(=O)O"],
    ["(1E)-(1-2H1)prop-1-ene", "[2H]/C=C/C"],
  ])("%s", (name, smiles) => expect(read(name)).toEqual([of(smiles)]));
});

describe("the older ways of saying them", () => {
  it.each([
    ["trideuteriomethanol", "[2H]C([2H])([2H])O"],
    ["hexadeuteriobenzene", "[2H]c1c([2H])c([2H])c([2H])c([2H])c1[2H]"],
    ["2-(trideuteriomethyl)pyridine", "[2H]C([2H])([2H])c1ccccn1"],
    ["1,1-dideuterioethanol", "[2H]C([2H])(O)C"],
    ["4-tritiobenzoic acid", "[3H]c1ccc(cc1)C(=O)O"],
    ["chloroform-d", "[2H]C(Cl)(Cl)Cl"],
    ["benzene-d6", "[2H]c1c([2H])c([2H])c([2H])c([2H])c1[2H]"],
    ["(D3)methanol", "[2H]C([2H])([2H])O"],
    ["(2H6)dimethyl sulfoxide", "[2H]C([2H])([2H])S(=O)C([2H])([2H])[2H]"],
    ["perdeuteriotoluene", "[2H]c1c([2H])c([2H])c(C([2H])([2H])[2H])c([2H])c1[2H]"],
    ["hexadeuterioethanol", "[2H]C([2H])([2H])C([2H])([2H])O[2H]"],
    ["pentadeuterioglycine", "[2H]N([2H])C([2H])([2H])C(=O)O[2H]"],
    ["succinic acid-2,2,3,3-d4", "OC(=O)C([2H])([2H])C([2H])([2H])C(=O)O"],
    ["deuterium oxide", "[2H]O[2H]"],
    ["tritium", "[3H][3H]"],
  ])("%s", (name, smiles) => expect(read(name)).toEqual([of(smiles)]));
});

it("with \"per\" the hydrogen of carbon, and then the acid's too", () =>
  expect(read("perdeuterioacetic acid")).toEqual(["[2H]C([2H])([2H])C(=O)O", "[2H]C([2H])([2H])C(=O)O[2H]"].map(of)));

describe("hydrogen of a ring is no isotope (P-14.7)", () => {
  it("behind a number, or with a hyphen behind it", () => {
    expect(isotopesAt("quinolin-2(1H)-one", 10)).toBeNull();
    expect(isotopesAt("furan-2(3H)-one", 7)).toBeNull();
    expect(isotopesAt("(2H)-pyran", 0)).toBeNull();
    expect(isotopesAt("2(3H)furanone", 1)).toBeNull();
    expect(isotopesAt("(3H)furanone", 0)).not.toBeNull();
    expect(read("furan-2(3H)-one")).toEqual([of("O=C1CC=CO1")]);
  });
  it("a mass number no isotope has is none", () => expect(isotopesAt("(113C)methane", 0)).toBeNull());
});
