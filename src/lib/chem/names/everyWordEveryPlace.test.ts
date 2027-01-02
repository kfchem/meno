import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";
import { AMINO_ACIDS } from "./table/amino";

const idOf = (smiles: string) => identity(smilesInput(smiles) as IdentityInput).text;
const first = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings[0].identity;
};
const are = (names: [string, string][]) => it.each(names)("%s", (name, smiles) => expect(first(name)).toBe(idOf(smiles)));
const refused = (names: string[]) => it.each(names)("%s is refused", (name) => expect("stopped" in readName(name)).toBe(true));

describe("the nitrogen of proline is its 1, and the last carbon has no number (P-103.1.1)", () => {
  are([
    ["N-methylprolinal", "CN1CCCC1C=O"],
    ["1-benzylprolinaldehyde", "C1CC(N(C1)Cc1ccccc1)C=O"],
    ["N-acetylprolinol", "CC(=O)N1CCCC1CO"],
    ["N-ethylprolinonitrile", "CCN1CCCC1C#N"],
  ]);
  it("no amino alcohol, aldehyde or nitrile has one locant on two atoms", () => {
    const twice = AMINO_ACIDS.filter((r) => /(?:ol|al|aldehyde|nitrile)$/.test(r.word)).filter((r) => {
      const said = (r.locants ?? []).filter((l) => l);
      return new Set(said).size !== said.length;
    });
    expect(twice.map((r) => r.word)).toEqual([]);
  });
});

describe("a name within another word is not that name", () => {
  // (benzenethiol, not a hydroxythiophene)
  refused(["thiophenol carbamate", "4-chlorothiophenol N-methylcarbamate"]);
  are([["4-chlorophenol N-methylcarbamate", "CNC(=O)Oc1ccc(Cl)cc1"]]);
  // (the insecticide, not a diazinone)
  refused(["diazinon N-oxide"]);
});

describe("a chain of thousands of atoms is refused and nothing breaks", () => {
  refused(["diliane", "hexaliane", "nonalianoic acid", "cyclohexaliane"]);
  are([["hectane", "C".repeat(100)]]);
});
