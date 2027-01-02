import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const is = (smiles: string) => identity(smilesInput(smiles) as never).text;
const readings = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};

describe("an acyl group without a place, before an acid that has a hydroxy group by its own name", () => {
  // (an ester of that hydroxy group, by the letter O where a place is given: P-102.5.6.1.1)
  it.each([
    ["butanoylcarnitine", "CCCC(=O)OC(CC(=O)[O-])C[N+](C)(C)C"],
    ["butanoyl-L-carnitine", "CCCC(=O)O[C@H](CC(=O)[O-])C[N+](C)(C)C"],
    ["(R)-butanoylcarnitine", "CCCC(=O)O[C@H](CC(=O)[O-])C[N+](C)(C)C"],
    ["[(5Z)-dec-5-enoyl]carnitine", "CCCC/C=C\\CCCC(=O)OC(CC(=O)[O-])C[N+](C)(C)C"],
    ["propanoyllactic acid", "CCC(=O)OC(C)C(=O)O"],
    ["benzoylglycolic acid", "O=C(c1ccccc1)OCC(=O)O"],
  ])("%s", (name, smiles) => expect(readings(name)).toEqual([is(smiles)]));
  it.each([
    ["ethyllactic acid", "CCC(O)(C)C(=O)O"],
    ["O-butanoylcarnitine", "CCCC(=O)OC(CC(=O)[O-])C[N+](C)(C)C"],
    ["acetylserine", "CC(=O)NC(CO)C(=O)O"],
  ])("as before: %s", (name, smiles) => expect(readings(name)[0]).toBe(is(smiles)));
  it("as before: formyl is on the ring too", () => expect(readings("formylsalicylic acid")).toContain(is("O=Cc1ccc(O)c(c1)C(=O)O")));
});

describe("words in general use for one compound", () => {
  it.each([
    ["aminocarnitine", "NC(CC(=O)[O-])C[N+](C)(C)C"],
    ["methylumbelliferone", "CC1=CC(=O)Oc2cc(O)ccc12"],
    ["ethylnorepinephrine", "CCC(N)C(O)c1ccc(O)c(O)c1"],
    ["methylsynephrine", "CNC(C)C(O)c1ccc(O)cc1"],
    ["clorindione", "O=C1C(c2ccc(Cl)cc2)C(=O)c2ccccc12"],
    ["chlorindione", "O=C1C(c2ccc(Cl)cc2)C(=O)c2ccccc12"],
    ["2,6,8-trioxopurine", "O=c1[nH]c(=O)c2[nH]c(=O)[nH]c2[nH]1"],
    ["ribose 1-phosphate", "OC[C@H]1OC(OP(=O)(O)O)[C@H](O)[C@@H]1O"],
    ["deoxyribose 1-phosphate", "OC[C@H]1OC(OP(=O)(O)O)C[C@@H]1O"],
    ["N-dinitrophenylglycine", "OC(=O)CNc1ccc(cc1[N+](=O)[O-])[N+](=O)[O-]"],
    ["N-(3,5-dinitrophenyl)glycine", "OC(=O)CNc1cc(cc(c1)[N+](=O)[O-])[N+](=O)[O-]"],
    ["tiglyl acetate", "C/C=C(\\C)COC(C)=O"],
    ["tiglyl alcohol", "C/C=C(\\C)CO"],
    ["tigloyl chloride", "C/C=C(\\C)C(=O)Cl"],
  ])("%s", (name, smiles) => expect(readings(name)[0]).toBe(is(smiles)));
  // (the same compound by a name that leaves nothing out, each of these held against its structure in another file)
  it.each([
    ["2,6-dioxopurine", "xanthine"],
    ["tropine benzoate", "tropan-3alpha-yl benzoate"],
    ["kaurene", "ent-kaur-16-ene"],
    ["(-)-kaur-16-ene", "ent-kaur-16-ene"],
    ["(-)-kaur-16-en-19-oic acid", "ent-kaur-16-en-19-oic acid"],
    ["malyl-CoA", "(3-carboxy-3-hydroxypropanoyl)-CoA"],
    ["dibutyryladenosine 3',5'-cyclic monophosphate", "N6,2'-O-dibutyryladenosine 3',5'-cyclic monophosphate"],
  ])("%s is %s", (name, whole) => {
    expect("readings" in readName(whole)).toBe(true);
    expect(readings(name)[0]).toBe(readings(whole)[0]);
  });
  it("abiraterone's esters are esters, not two compounds side by side", () => {
    const r = readName("abiraterone butanoate");
    expect("readings" in r && r.readings[0].smiles.includes(".")).toBe(false);
  });
  it("trichothecene has the epoxide every one of them has", () => {
    expect(readings("trichothecene")[0]).toBe(readings("12,13-epoxytrichothec-9-ene")[0]);
    expect(readings("4-hydroxytrichothecene")[0]).toBe(readings("4-hydroxy-12,13-epoxytrichothec-9-ene")[0]);
  });
});

describe("two double bonds without places", () => {
  it("are on four carbons before they are on three", () => {
    const r = readName("decadienoic acid");
    expect("readings" in r && r.readings[0].identity).toBe(is("OC(=O)C=CC=CCCCCC"));
    expect("readings" in r && r.readings.some((x) => x.identity === is("OC(=O)C=C=CCCCCCC"))).toBe(true);
  });
});
