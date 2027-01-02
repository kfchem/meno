import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
import { MEANT_FIRST } from "./table/everyday";

/** The readings of a name, in their order, or none where it is refused. */
const all = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [] : r.readings.map((x) => x.identity);
};
const is = (smiles: string) => identity(smilesInput(smiles)).text;

describe("a name without places gives every compound the rules name so (P-14.3.4)", () => {
  // each list counted by hand: the chain that holds the suffix, or that begins at the free valence, is the parent whatever else is longer (P-44.1.1)
  it.each([
    ["ethylhexanol", ["CCCCC(CC)CO", "CCCC(CC)CCO", "CCC(CC)CCCO", "CCCC(CC)C(C)O", "CCC(CC)CC(C)O", "CCCC(O)(CC)CC", "CCC(CC)C(O)CC"]],
    ["ethylhexanoic acid", ["CCCCC(CC)C(=O)O", "CCCC(CC)CC(=O)O", "CCC(CC)CCC(=O)O"]],
    ["methylbutanoic acid", ["CCC(C)C(=O)O", "CC(C)CC(=O)O"]],
    ["methylpentanamine", ["CCCC(C)CN", "CCC(C)CCN", "CC(C)CCCN", "CCCC(C)(C)N", "CCC(C)C(C)N", "CC(C)CC(C)N", "CCC(N)C(C)C", "CCC(C)(N)CC"]],
    ["propylheptanol", ["CCCCCC(CCC)CO", "CCCCC(CCC)CCO", "CCCC(CCC)CCCO", "CCCCC(CCC)C(C)O", "CCCC(CCC)CC(C)O", "CCCC(CCC)C(O)CC", "CCCC(O)(CCC)CCC"]],
    ["methylcyclohexanol", ["CC1(O)CCCCC1", "CC1CCCCC1O", "CC1CCCC(O)C1", "CC1CCC(O)CC1"]],
    ["aminobutanol", ["CCCC(N)O", "CCC(N)CO", "CC(N)CCO", "NCCCCO", "CCC(O)CN", "CCC(C)(N)O", "CC(N)C(C)O", "CC(O)CCN"]],
    ["ethylbenzaldehyde", ["CCC1=CC=CC=C1C=O", "CCC1=CC=CC(C=O)=C1", "CCC1=CC=C(C=O)C=C1"]],
    ["diethyl methylmalonate", ["CCOC(=O)C(C)C(=O)OCC"]],
    ["ethylhexyl acetate", ["CCCCC(CC)COC(C)=O", "CCCC(CC)CCOC(C)=O", "CCC(CC)CCCOC(C)=O", "CCCCCC(CC)OC(C)=O"]],
    ["octyldodecanol", ["CCCCCCCCCCC(CO)CCCCCCCC", "CCCCCCCCCC(CCO)CCCCCCCC", "CCCCCCCCC(CCCO)CCCCCCCC", "CCCCCCCCCC(C(C)O)CCCCCCCC", "CCCCCCCCC(CC(C)O)CCCCCCCC", "CCCCCCCCC(C(O)CC)CCCCCCCC"]],
    ["ethylhexan-3-yl acetate", ["CCCC(CC)(CC)OC(C)=O", "CCC(CC)C(CC)OC(C)=O"]],
  ])("%s", (name, smiles) => {
    expect(new Set(all(name))).toEqual(new Set(smiles.map(is)));
    expect(all(name)).toHaveLength(smiles.length);
  });
  it("chlorophenylpropanol: fifteen with a chlorophenyl group, thirteen with both groups on the chain", () => expect(all("chlorophenylpropanol")).toHaveLength(28));
  it("2-ethylhexyl comes first, and a group on the carbon of the free valence last (P-29.3.2.1, P-29.3.2.2)", () => {
    expect(all("ethylhexanol")[0]).toBe(is("CCCCC(CC)CO"));
    expect(all("di(ethylhexyl) phthalate")[0]).toBe(is("CCCCC(CC)COC(=O)C1=CC=CC=C1C(=O)OCC(CC)CCCC"));
    expect(all("methylpropyl acetate")).toEqual(["CC(C)COC(C)=O", "CCC(C)OC(C)=O"].map(is));
  });
  it("leaves out what the rules name by a longer chain (P-44.3)", () => {
    expect(all("ethylhexane")).toEqual([is("CCCC(CC)CC")]);
    expect(all("methylpentane")).toHaveLength(2);
    expect(all("methylethyl acetate")).toEqual([is("CC(C)OC(C)=O")]);
  });
  it("a double bond is the parent's as a suffix is: 2-ethylhex-1-ene", () => expect(all("ethylhexene")).toContain(is("CCCCC(=C)CC")));
});

describe("the compound a name is in general use for comes first", () => {
  it.each(Object.entries(MEANT_FIRST))("%s: %s", (name, as) => {
    const [first] = all(as);
    expect(first).toBeTruthy();
    expect(all(as)).toHaveLength(1);
    expect(all(name)[0]).toBe(first);
  });
  it.each([
    ["dioxane", "C1COCCO1", 3],
    ["methylpentanediol", "CC(O)CC(C)(C)O", 22],
    ["mercaptoethanol", "OCCS", 2],
    ["trinitrotoluene", "CC1=C([N+](=O)[O-])C=C([N+](=O)[O-])C=C1[N+](=O)[O-]", 6],
    ["trioxazine", "COC1=CC(=CC(OC)=C1OC)C(=O)N1CCOCC1", 1],
    ["methylthioadenosine", "CSC[C@H]1O[C@@H](N2C=NC3=C2N=CN=C3N)[C@H](O)[C@@H]1O", 3],
    ["nitroarginine", "NC(CCCNC(=N)N[N+](=O)[O-])C(=O)O", 7],
    ["N-methylphenylethanolamine", "CNCC(O)C1=CC=CC=C1", 2],
    ["thioxolone", "OC1=CC=C2SC(=O)OC2=C1", 4],
  ])("%s", (name, smiles, n) => {
    expect(all(name)[0]).toBe(is(smiles));
    expect(all(name)).toHaveLength(n);
  });
  it("and dithianone is the fungicide before the ketones of dithiane", () => expect(all("dithianone")[0]).toBe(all("dithianon")[0]));
});

describe("a ring named from its atoms (P-22.2.2)", () => {
  it.each(["tetrazocane", "tetroxane", "tetrathiane", "hexathiocane", "pentazocane", "dioxadithiane", "fluorazine", "iodazine"])("%s does not say where its atoms stand, and is refused (P-22.2.2.1.7)", (name) => expect(all(name)).toEqual([]));
  it.each([
    ["tetrazine", "C1=NN=CN=N1"],
    ["3,6-diphenyltetrazine", "C1=CC=CC=C1C1=NN=C(N=N1)C1=CC=CC=C1"],
    ["1,2,3,4-tetrazine", "C1=CN=NN=N1"],
    ["1,2,4,5-tetroxane", "C1OOCOO1"],
    ["pentazine", "C1=NN=NN=N1"],
    ["hexathiane", "S1SSSSS1"],
    ["tetroxolane", "C1OOOO1"],
    ["pentathiepine", "C1=CSSSSS1"],
  ])("%s does", (name, smiles) => expect(all(name)).toEqual([is(smiles)]));
  it("with three such atoms or fewer, or one way for them to stand, all readings are given", () => {
    expect(all("triazine")).toHaveLength(3);
    expect(all("oxadiazole")).toHaveLength(4);
    expect(all("tetrazole")[0]).toBe(is("C1=NN=NN1"));
  });
});
