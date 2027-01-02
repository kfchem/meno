/** Chains of two elements in turn that are not carbon (P-21.2.3.1): the later element of O, S, Se, Te, N, P ... at both ends. Names and structures made for this file. */
import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";

const key = (s: string) => identity(smilesInput(s)).text;
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};

describe("sulfur, selenium and tellurium at the ends", () => {
  it.each([
    ["dithioxane", "SOS"],
    ["ethyldithioxane", "CCSOS"],
    ["1-ethyl-3-methyldithioxane", "CCSOSC"],
    ["dithioxane-1,3-diol", "OSOSO"],
    ["trithioxane", "SOSOS"],
    ["dimethyldiselenathiane", "C[Se]S[Se]C"],
    ["ditelluroxane", "[TeH]O[TeH]"],
  ])("%s is a chain and no ring", (name, smiles) => expect(read(name)).toEqual([key(smiles)]));
});

describe("what it leaves as it was", () => {
  it("a ring whose places are said", () => expect(read("1,2,4-oxadithiane")).toEqual([key("C1CSCSO1")]));
  it("silicon at the ends", () => expect(read("hexamethyldisilathiane")).toEqual([key("C[Si](C)(C)S[Si](C)(C)C")]));
  // (oxygen is before sulfur, so it is at no end of such a chain: a ring with three of its places not said)
  it("oxygen is at no end", () => expect(read("dioxathiane").length).toBeGreaterThan(1));
});
