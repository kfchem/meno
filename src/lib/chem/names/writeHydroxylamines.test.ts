/**
 * Names on hydroxylamine with a group on its oxygen (P-68.3.1.1.1.2) and on the amides of nitrous and nitric acid, which come
 * before amines in the order of the classes. Each name is worked out by the rule beside it.
 */
import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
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

  it("gives no name on it beside an amine or a second one, or with an imidoyl group on the oxygen; with an acyl group there the name is not the preferred one", () => {
    for (const smiles of ["NOCCN", "NOCCON", "NOC(C)=N"]) expect(named(smiles)).toHaveProperty("none");
    expect(named("NOC(C)=O")).toMatchObject({ name: "O-acetylhydroxylamine", preferred: false });
  });
});

describe("the amides of nitrous and nitric acid (P-67.1.2.6.3)", () => {
  const ROWS: [string, string][] = [
    ["CN(C)N=O", "dimethylnitrous amide"],
    ["CNN=O", "methylnitrous amide"],
    ["CCCCN(CC)N=O", "butyl(ethyl)nitrous amide"],
    ["CN(N=O)c1ccccc1", "methyl(phenyl)nitrous amide"],
    ["OCCN(CCO)N=O", "bis(2-hydroxyethyl)nitrous amide"],
    ["NCCN(C)N=O", "(2-aminoethyl)(methyl)nitrous amide"],
    ["CN(C)[N+](=O)[O-]", "dimethylnitramide"],
    ["CN(CCl)[N+](=O)[O-]", "(chloromethyl)(methyl)nitramide"],
  ];
  it.each(ROWS)("%s is %s", (smiles, name) => {
    expect(named(smiles)).toEqual({ name, preferred: true });
    const read = readName(name);
    expect("readings" in read && read.readings[0].identity).toBe(identity(smilesInput(smiles)!).text);
  });

  it("is no parent beside an amide or an acid of carbon, which come first (P-41), nor with its nitrogen in a ring", () => {
    expect(named("NC(=O)N(C)N=O")).toMatchObject({ name: "N-methyl-N-nitrosourea" });
    expect(named("CN(N=O)CCC(=O)O")).toMatchObject({ name: expect.stringMatching(/propanoic acid$/) });
    for (const smiles of ["CC(=O)N(C)N=O", "O=NN1CCCCC1", "CN(N=O)CCN(C)N=O"]) expect(JSON.stringify(named(smiles))).not.toMatch(/nitrous|nitramide/);
  });
});
