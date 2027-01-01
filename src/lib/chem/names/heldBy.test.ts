/** Ring groups whose name does not say by which place they are held (P-14.3.4 asks for it): the one general use means comes first, the others after it. */
import { describe, expect, it } from "vitest";
import { identity, type IdentityInput } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";

const of = (smiles: string) => identity(smilesInput(smiles) as unknown as IdentityInput).text;
const all = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};

describe("a ring group without its place", () => {
  it.each([
    ["4-(1H-imidazolyl)phenol", "Oc1ccc(cc1)n1ccnc1", 4],
    ["4-(imidazolylmethyl)phenol", "Oc1ccc(cc1)Cn1ccnc1", 4],
    ["2-(1H-1,2,4-triazolyl)ethanol", "OCCn1cncn1", 3],
    ["2-(4H-1,2,4-triazolyl)ethanol", "OCCn1cnnc1", 2],
    ["4-(1H-pyrazolyl)phenol", "Oc1ccc(cc1)n1cccn1", 4],
    ["3-(hexahydro-1H-azepinyl)propanenitrile", "N#CCCN1CCCCCC1", 4],
    ["2-morpholinylethanol", "OCCN1CCOCC1", 3],
    ["3-piperidinylpropan-1-ol", "OCCCN1CCCCC1", 1],
  ])("%s is held by nitrogen first", (name, smiles, ways) => {
    expect(all(name)[0]).toBe(of(smiles));
    expect(all(name)).toHaveLength(ways);
  });
  it("indolyl is held by its carbon 3 first", () => expect(all("2-indolylethanol").slice(0, 2)).toEqual([of("OCCc1c[nH]c2ccccc12"), of("OCCc1cc2ccccc2[nH]1")]));
  it("a place that is said is the one", () => {
    expect(all("4-(1H-imidazol-2-yl)phenol")).toEqual([of("Oc1ccc(cc1)c1ncc[nH]1")]);
    expect(all("2-(morpholin-2-yl)ethanol")).toEqual([of("OCCC1CNCCO1")]);
  });
  it("a pyridine is never held by its nitrogen", () => expect(all("4-pyridinylphenol")).toHaveLength(3));
});
