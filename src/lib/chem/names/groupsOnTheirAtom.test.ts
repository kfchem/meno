// Groups on the atom the name means: before thiol, before an amine or amino acid by another word, and before ketone. Structures worked out by hand.
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const same = (name: string, smiles: string) => {
  const r = readName(name);
  if ("stopped" in r) throw new Error(r.stopped.said);
  expect(r.readings[0].identity).toBe(identity(smilesInput(smiles) as never).text);
};

describe("a group on the atom its name means", () => {
  it.each([
    ["butylthiol", "CCCCS"], // P-63.1.5
    ["3-pyridylthiol", "Sc1cccnc1"],
    ["ethylselenol", "CC[SeH]"],
    ["glycyl-gamma-aminobutyric acid", "NCC(=O)NCCCC(=O)O"], // P-103.3
    ["beta-alanyl-4-aminobutyric acid", "NCCC(=O)NCCCC(=O)O"],
    ["glycyl-p-aminobenzoic acid", "NCC(=O)Nc1ccc(cc1)C(=O)O"],
    ["glycyl-tryptamine", "NCC(=O)NCCc1c[nH]c2ccccc12"],
    ["glycyl chloromethyl ketone", "NCC(=O)CCl"],
    ["ethyl-p-chlorophenyl ketone", "CCC(=O)c1ccc(Cl)cc1"], // P-64.2.2.2
    ["1,1'-{ethane-1,2-diylbis[(dimethylammonio)ethane-2,1-diyl]}dipyridinium", "c1cc[n+](cc1)CC[N+](C)(C)CC[N+](C)(C)CC[n+]1ccccc1"], // P-73.6
  ])("%s", same);
});
