import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import type { IdentityInput } from "../identity";
import { writeName } from "./write";

const input = (smiles: string) => fromSmiles(smiles) as unknown as IdentityInput;

/**
 * Of two like amines on one N with the same places {N,2} the one whose first group stands on N has the lower row (P-14.3.5, P-45.2.3); an example of P-73.4 has the
 * other parent, by the alphabet (P-45.5). The name follows the rule and is not said to be preferred.
 */
describe("two parents that only a place on N against a number tells apart", () => {
  it.each([
    ["N-(2-ethoxyethyl)-2-methoxy-N-methylethan-1-amine", "CCOCCN(C)CCOC"],
    ["N-(4-bromophenyl)-4-chloroaniline", "Clc1ccc(Nc2ccc(Br)cc2)cc1"],
  ])("%s is not said to be preferred", (name, smiles) => expect(writeName(input(smiles))).toEqual({ name, preferred: false }));
  it.each([
    ["2-ethoxy-N-(2-ethoxyethyl)-N-methylethan-1-amine", "CCOCCN(C)CCOCC"],
    ["2-chloro-N-(4-chloro-2-methylphenyl)-4-methylaniline", "Cc1ccc(Nc2ccc(Cl)cc2C)c(Cl)c1"],
    ["N-(4-methoxyphenyl)-2-methylaniline", "COc1ccc(Nc2ccccc2C)cc1"],
  ])("%s is, where numbers tell them apart or both are one", (name, smiles) => expect(writeName(input(smiles))).toEqual({ name, preferred: true }));
});

describe("the group of a thioamide held by its N (P-66.1.4.4)", () => {
  it.each([
    ["4-(propanethioamido)benzoic acid", "CCC(=S)Nc1ccc(cc1)C(=O)O"],
    ["3-(N-methylpropanethioamido)benzoic acid", "CCC(=S)N(C)c1cccc(c1)C(=O)O"],
    ["3-(cyclopentanecarbothioamido)benzoic acid", "S=C(Nc1cccc(c1)C(=O)O)C1CCCC1"],
    ["4-(propaneselenoamido)benzoic acid", "CCC(=[Se])Nc1ccc(cc1)C(=O)O"],
  ])("%s", (name, smiles) => expect(writeName(input(smiles))).toMatchObject({ name }));
});
