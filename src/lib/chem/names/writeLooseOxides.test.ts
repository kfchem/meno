/** Oxides of nitrogen outside rings: amines and imines (P-62.5), diazenes (P-68.3.1.3.3.1). */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { writeName } from "./write";

const key = (smiles: string) => identity(smilesInput(smiles) as never).text;
const same = (rows: [string, string, boolean][]) =>
  it.each(rows)("%s is %s", (smiles, name, preferred) => {
    expect(writeName(smilesInput(smiles) as never)).toMatchObject({ name, preferred });
    const r = readName(name);
    expect("stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity)).toEqual([key(smiles)]);
  });

describe("amine and imine oxides (P-62.5)", () => {
  same([
    ["C[N+](C)(C)[O-]", "N,N-dimethylmethanamine N-oxide", true],
    ["CC[N+]([O-])(C)c1ccccc1", "N-ethyl-N-methylaniline N-oxide", true],
    ["C=[N+](Cl)[O-]", "N-chloromethanimine N-oxide", true],
    ["CC(C)[N+]([O-])=Cc1ccccc1", "1-phenyl-N-(propan-2-yl)methanimine N-oxide", true],
    // (the oxide stands before the acid)
    ["C[N+]([O-])(C)CC(=O)O", "1-carboxy-N,N-dimethylmethanamine N-oxide", false],
  ]);
});

describe("azoxy compounds (P-68.3.1.3.3.1)", () => {
  same([
    ["[O-][N+](=Nc1ccccc1)c1ccccc1", "diphenyldiazene oxide", true],
    ["CCN=[N+]([O-])c1ccccc1", "1-ethyl-2-phenyldiazene 2-oxide", true],
    ["CC[N+]([O-])=Nc1ccccc1", "1-ethyl-2-phenyldiazene 1-oxide", true],
    ["O=C(O)c1ccc(cc1)N=[N+]([O-])c1ccccc1", "1-(4-carboxyphenyl)-2-phenyldiazene 2-oxide", false],
  ]);
  it("is not read where the place is missing and the halves are unlike, nor with a letter the oxygen turns", () => {
    for (const name of ["methyl(phenyl)diazene oxide", "(E)-diphenyldiazene oxide"]) expect("stopped" in readName(name)).toBe(true);
  });
});
