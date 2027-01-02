/**
 * Names on hydroxylamine with a group on its oxygen (P-68.3.1.1.1.2) and of amines with a nitroso group, which are for general use: the
 * preferred name is a nitrous amide's, in the order of the classes. Each name is worked out by the rule beside it.
 */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { writeName } from "./write";

const named = (smiles: string) => writeName(smilesInput(smiles)!);

describe("hydroxylamine with a group on its oxygen", () => {
  const ROWS: [string, string, string][] = [
    ["CON", "O-methylhydroxylamine", "P-68.3.1.1.1.2"],
    ["NOc1ccccc1", "O-phenylhydroxylamine", "P-68.3.1.1.1.2"],
    ["NOCCOC", "O-(2-methoxyethyl)hydroxylamine", "P-68.3.1.1.1.2"],
    // (a group on both: an amine with a group on the oxygen)
    ["CCNOC", "N-methoxyethanamine", "P-68.3.1.1.1.3"],
    // (beside a senior class a prefix)
    ["NOCCO", "2-(aminooxy)ethan-1-ol", "P-41"],
  ];
  it.each(ROWS)("%s is %s (%s)", (smiles, name) => expect(named(smiles)).toEqual({ name, preferred: true }));

  it("gives no name on it beside an amine or a second one, or with an acyl group on the oxygen", () => {
    for (const smiles of ["NOCCN", "NOCCON", "NOC(C)=O", "NOC(C)=N"]) expect(named(smiles)).toHaveProperty("none");
  });
});

describe("an amine with a nitroso group", () => {
  const ROWS: [string, string][] = [
    ["CN(C)N=O", "N-methyl-N-nitrosomethanamine"],
    ["CCCCN(CC)N=O", "N-ethyl-N-nitrosobutan-1-amine"],
    ["CN(N=O)c1ccccc1", "N-methyl-N-nitrosoaniline"],
  ];
  it.each(ROWS)("%s is %s, not said to be preferred", (smiles, name) => expect(named(smiles)).toEqual({ name, preferred: false }));
});
