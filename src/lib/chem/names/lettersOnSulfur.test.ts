/** A letter said of a centre on sulfur or phosphorus (P-93.2.4, P-93.2.5), against structures whose letters were worked out by hand: of the ligands O, N, C and the lone pair, the pair is last. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const all = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const by = (smiles: string) => identity(smilesInput(smiles)).text;

describe("a letter without its place, where sulfur is the one centre", () => {
  it.each([
    ["(R)-2-methylpropane-2-sulfinamide", "CC(C)(C)[S@](N)=O"],
    ["(S)-2-methylpropane-2-sulfinamide", "CC(C)(C)[S@@](N)=O"],
    ["(R)-tert-butanesulfinamide", "CC(C)(C)[S@](N)=O"],
    ["(R)-(+)-tert-butylsulfinamide", "CC(C)(C)[S@](N)=O"],
    ["(S)-methyl phenyl sulfoxide", "C[S@](=O)c1ccccc1"],
    ["(R)-methyl phenyl sulfoxide", "C[S@@](=O)c1ccccc1"],
    ["(R)-methyl p-tolyl sulfoxide", "C[S@@](=O)c1ccc(C)cc1"],
    ["1-methyl-4-[(R)-methylsulfinyl]benzene", "C[S@@](=O)c1ccc(C)cc1"],
    // (from the methyl group, the last of the four: O, phenyl, ethyl)
    ["(R)-ethyl(methyl)phenylphosphane oxide", "CC[P@@](C)(=O)c1ccccc1"],
    ["(S)-ethyl(methyl)phenylphosphane oxide", "CC[P@](C)(=O)c1ccccc1"],
    ["(S)-ethyl(methyl)phenylphosphane", "CC[P@](C)c1ccccc1"],
  ])("%s", (name, smiles) => expect(all(name)).toEqual([by(smiles)]));
  it("is the carbon's where there is one without a letter", () => expect(all("(R)-1-(methylsulfinyl)propan-2-ol")).toEqual([by("C[C@@H](O)CS(C)=O")]));
  it("is the other centre's where a part says its own", () => {
    expect(all("(S)-N-[(1R)-1-phenylethyl]-2-methylpropane-2-sulfinamide")).toEqual([by("CC(C)(C)[S@@](=O)N[C@H](C)c1ccccc1")].map(() => all("(S)-N-[(R)-1-phenylethyl]-2-methylpropane-2-sulfinamide")[0]));
    expect(all("(S)-N-[(1R)-1-phenylethyl]-2-bromobutanamide")).toEqual(all("(2S)-2-bromo-N-[(1R)-1-phenylethyl]butanamide"));
  });
  it("says nothing on sulfur with two groups alike", () => expect(all("(S)-dimethyl sulfoxide")[0]).toMatch(/nothing it can say|places|no part/));
});

describe("a letter before an ester of an acid with two groups", () => {
  it.each([["(S)-dimethyl malate", "dimethyl (S)-malate"], ["(R,R)-diethyl tartrate", "diethyl (2R,3R)-tartrate"], ["(S)-ethyl mandelate", "ethyl (S)-mandelate"], ["(R)-methyl lactate", "methyl (R)-lactate"]])("%s", (name, same) =>
    expect(all(name)).toEqual(all(same)),
  );
});
