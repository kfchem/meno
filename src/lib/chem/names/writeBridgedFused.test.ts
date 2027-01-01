import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { writeName } from "./write";

/** Worked out by hand from the rules. */
const NAMES: [string, string, string][] = [
  ["one atom over two rings, P-25.4.3.4.1", "1,4-dihydro-1,4-methanonaphthalene", "C1C2C=CC1c1ccccc12"],
  ["two over three rings", "9,10-dihydro-9,10-ethanoanthracene", "C1CC2c3ccccc3C1c1ccccc12"],
  ["oxygen", "1,4-dihydro-1,4-epoxynaphthalene", "O1C2C=CC1c1ccccc12"],
  ["nitrogen, its place after the system's, P-25.4.4", "9-methyl-1,4-dihydro-1,4-azanonaphthalene", "CN1C2C=CC1c1ccccc12"],
  ["indicated hydrogen before the whole, P-25.7.1.3.2", "octahydro-1H-4,7-methanoindene", "C1CC2C3CCC(C3)C2C1"],
  ["a bridge with a double bond", "1,4-dihydro-1,4-ethenonaphthalene", "C1=CC2C=CC1c1ccccc12"],
  ["the most double bonds in the system, P-25.4.3.4.2 (j)", "1,4-dihydro-1,4-ethanonaphthalene", "C1CC2C=CC1c1ccccc12"],
  ["and the same from the other end", "1,4-dihydro-1,4-ethanonaphthalene", "C1=CC2CCC1c1ccccc12"],
  ["the most atoms in the system, (b)", "4,5-dihydro-2H-2,5-methano-1,3-benzodioxepine", "C1OC2CC1c1ccccc1O2"],
  ["the fewer other atoms in it, (c), and a bridge of two kinds, P-25.4.2.3.1", "10-methyl-1,4-dihydro-1,4-(azanomethano)naphthalene", "CN1C2C=CC(C1)c1ccccc12"],
  ["a group on the bridge", "1,4-dihydro-1,4-methanonaphthalen-9-one", "O=C1C2C=CC1c1ccccc12"],
];

describe("a fused system with a bridge", () => {
  it.each(NAMES)("%s: %s", (_, name, smiles) => {
    expect(writeName(smilesInput(smiles))).toEqual({ name, preferred: true });
  });
  it("does not number a fused system round a carbon with four bonds in it, which others number otherwise", () => {
    const made = writeName(smilesInput("C1CNC2Cc3cccc4c3C15C2Cc2c6ccccc6[nH]c2C5O4"));
    expect(made).toMatchObject({ preferred: false });
    expect("name" in made && made.name).not.toMatch(/methano.*carbazole/);
  });
  it("keeps the name of von Baeyer where no two rings of five atoms are fused (P-52.2.4.1)", () => {
    expect(writeName(smilesInput("C1CC2CCC1C2"))).toEqual({ name: "bicyclo[2.2.1]heptane", preferred: true });
  });
});
