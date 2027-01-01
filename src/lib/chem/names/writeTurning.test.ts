import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { writeName } from "./write";

/** A word of its own ("hydrazinyl", "2-hydroxybenzoyl") stands for a whole group, never for a part of a ring: laid there, the rest of the ring would be a group on it that holds the word again. Names worked out by hand. */
const written = (smiles: string) => writeName(smilesInput(smiles) as never);

describe("names of two rings joined by a chain", () => {
  it.each([
    ["[7-({2-[(2H-1,3-benzodioxole-4-carbonyl)oxy]ethoxy}carbonyl)-2H-1,3-benzodioxol-5-yl]acetic acid", "OC(=O)Cc1cc2OCOc2c(c1)C(=O)OCCOC(=O)c1cccc2OCOc12"],
    ["7-({2-[(2H-1,3-benzodioxole-4-carbonyl)oxy]ethoxy}carbonyl)-2H-1,3-benzodioxole-4-carboxylic acid", "OC(=O)c1ccc(C(=O)OCCOC(=O)c2cccc3OCOc23)c2OCOc12"],
    ["3-{1-[2-(1H-pyrazol-1-yl)ethyl]-1H-1,2,3-triazol-4-yl}propanoic acid", "OC(=O)CCc1cn(CCn2cccn2)nn1"],
  ])("writes %s", (name, smiles) => {
    expect(written(smiles)).toMatchObject({ name });
  });
});
