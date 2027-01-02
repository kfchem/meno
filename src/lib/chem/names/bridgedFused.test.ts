import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";

const of = (smiles: string) => identity(smilesInput(smiles) as IdentityInput).text;
const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : r.stopped.said;
};

/** Each structure worked out by hand from the places of the system and the numbers of the bridge's atoms. */
const KNOWN: [string, string, string][] = [
  ["P-25.4.2.1.1", "1,4-dihydro-1,4-methanonaphthalene", "C1=CC2CC1c1ccccc12"],
  ["P-25.4.2.1.1", "4a,8a-propanoquinoline", "N1=CC=CC23C=CC=CC12CCC3"],
  ["P-25.4.2.1.1", "9,10-dihydro-9,10-ethenoanthracene", "C1=CC2c3ccccc3C1c1ccccc12"],
  ["P-25.4.2.1.2", "9,10-dihydro-9,10-[1,2]benzenoanthracene-1-carboxylic acid", "OC(=O)c1cccc2c1C1c3ccccc3C2c2ccccc12"],
  ["P-25.4.2.1.4", "1,4-dihydro-1,4-epoxynaphthalen-6-ol", "Oc1ccc2C3C=CC(O3)c2c1"],
  ["P-25.4.2.1.4", "1,2,3,4-tetrahydro-1,4-epiminonaphthalene", "C1CC2NC1c1ccccc12"],
  ["P-25.4.3.1", "1,4,5,8-tetrahydro-1,4:5,8-dimethanoanthracene", "C1=CC2CC1c1cc3C4C=CC(C4)c3cc12"],
  // (without "dihydro" the double bonds are as many as can be, as in the rule's own example with a bridge of two carbons)
  ["P-25.4.4", "4,7-methanobenzo[b]thiophene", "S1C=CC2=C3C=CC(C3)=C12"],
  // (hydrogen said after the bridge, as older names have it)
  ["P-25.4.3.2", "octahydro-4,7-methano-1H-indene", "C1CC2C3CCC(C3)C2C1"],
  // (the oxygen is at the place cited first)
  ["P-25.4.3.2.2", "3,4-dihydro-1H-1,4-(epoxymethano)naphthalene", "C1CC2COC1c1ccccc12"],
  ["P-25.4.3.2.2", "3,4-dihydro-2H-2,4-(epoxymethano)chromene", "C1C2OCC1c1ccccc1O2"],
  ["P-25.4.3.2.2", "3,4-dihydro-2H-4,2-(epoxymethano)chromene", "C1C2COC1c1ccccc1O2"],
  // (9 is the bridge's atom at 4, 10 the one at 1)
  ["P-25.4.4", "5-chloro-1,2,3,4-tetrahydro-1,4-ethanonaphthalen-9-one", "Clc1cccc2C3CCC(C(=O)C3)c12"],
  // (11 is at 10 and 12 at 9, 13 beside 12)
  ["P-25.4.4.1", "1,13-dichloro-9,10-dihydro-9,10-[1,2]benzenoanthracene", "Clc1cccc2c1C1c3ccccc3C2c2cccc(Cl)c12"],
  // (the bridge at 8 before the one at 4: 9 is the carbon, 10 the oxygen)
  ["P-25.4.5.2", "9,9-dimethyl-1,4,5,8-tetrahydro-1,4-epoxy-5,8-methanonaphthalene", "CC1(C)C2C=CC1C1=C2C2C=CC1O2"],
  // (no double bond at the bridge's own atom, and its group there)
  ["P-25.4.4", "1,2,3,4-tetrahydro-1,4-methanonaphthalen-9-ol", "OC1C2CCC1c1ccccc12"],
];

describe("bridges on a fused system", () => {
  it.each(KNOWN)("%s %s", (_, name, smiles) => expect(read(name)).toEqual([of(smiles)]));

  it("epoxy on two atoms that can have no double bond beside it needs no hydro prefix (P-25.4.3.4.1)", () =>
    expect(read("4a,8a-epoxynaphthalene")).toEqual([of("C1=CC23C=CC=CC2(C=C1)O3")]));

  it("epoxy across a ring of the system leaves the double bonds the other bonds allow, as any bridge does (P-25.4.3.4.1)", () => {
    expect(read("1,4-epoxynaphthalene")).toEqual([of("O1C2=CC=C1c1ccccc12")]);
    expect(read("1,4-epoxy-5,8-methanonaphthalene")).toEqual([of("O1C2=CC=C1C1=C2C2=CC=C1C2")]);
    expect(read("1,4-epoxy-4a,8a-ethanonaphthalene")).toEqual([of("O1C2=CC=C1C13C=CC=CC21CC3")]);
  });

  it("epoxy on two atoms side by side that keep a double bond is refused, as on any parent (P-31.2.2)", () => {
    expect(typeof read("1,2-epoxynaphthalene")).toBe("string");
    expect(typeof read("2,3-epoxyanthracene")).toBe("string");
  });

  it("a bridge that does not fit says so", () => {
    expect(read("1,9-methanonaphthalene")).toContain("methanonaphthalene");
    expect(read("4a,4a-methanonaphthalene")).toContain("methanonaphthalene");
  });
});
