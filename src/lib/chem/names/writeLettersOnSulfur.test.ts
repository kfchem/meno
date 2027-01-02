/** The letter of a centre of sulfur, nitrogen, phosphorus or silicon in a written name (P-93.2, P-93.3.4.1): of the four on sulfur the lone pair is last. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { writeName } from "./write";

const written = (smiles: string) => {
  const r = writeName(smilesInput(smiles));
  return "none" in r ? r.none : r.name;
};

describe("a sulfoxide", () => {
  it.each([
    // (no place in the name: the letter is before the whole, P-93.3.4.1)
    ["CC[S@](C)=O", "(S)-(methanesulfinyl)ethane"],
    ["CC[S@](=O)c1ccccc1", "(S)-(ethanesulfinyl)benzene"],
    // (a place: before the group it is of)
    ["C[S@@](=O)c1ccc(C)cc1", "1-[(R)-methanesulfinyl]-4-methylbenzene"],
    ["NC(=O)C[S@](=O)CC", "2-[(R)-ethanesulfinyl]acetamide"],
    ["C[C@@H](O)C[S@](C)=O", "(2R)-1-[(S)-methanesulfinyl]propan-2-ol"],
    ["C[S@](=O)CC[S@@](C)=O", "1-[(R)-methanesulfinyl]-2-[(S)-methanesulfinyl]ethane"],
    // (an atom of a ring has its number, P-93.2.1)
    ["C[C@H]1CCC[S@](=O)C1", "(1S,3S)-3-methyl-1\u03bb4-thian-1-one"],
  ])("%s", (smiles, name) => expect(written(smiles)).toBe(name));
  it("with a centre in the chain the sulfur's group is named by is not written", () => expect(written("CC[C@@H](C)[S@](=O)c1ccccc1")).toMatch(/configuration/));
});

describe("a sulfinic acid's ester and amide", () => {
  it.each([
    ["CCO[S@](=O)c1ccc([N+](=O)[O-])cc1", "ethyl (S)-4-nitrobenzene-1-sulfinate"],
    ["CC(C)(C)[S@](N)=O", "(R)-2-methylpropane-2-sulfinamide"],
    ["CC(C)(C)[S@](=O)N[C@H](C)c1ccccc1", "(S)-2-methyl-N-[(1R)-1-phenylethyl]propane-2-sulfinamide"],
    // (no place in the word: it is in brackets, P-93.2.1)
    ["CO[S@](=O)c1ccccc1", "methyl (S)-(benzenesulfinate)"],
    ["N[S@](=O)c1ccccc1", "(R)-(benzenesulfinamide)"],
  ])("%s", (smiles, name) => expect(written(smiles)).toBe(name));
});

describe("nitrogen with four groups, phosphorus and silicon", () => {
  it.each([
    ["C=CC[N@+](C)(Cc1ccccc1)c1ccccc1.[Br-]", "(R)-N-benzyl-N-methyl-N-(prop-2-en-1-yl)anilinium bromide"],
    ["CC[P@](C)c1ccccc1", "(S)-ethyl(methyl)(phenyl)phosphane"],
    ["CCC[Si@@](C)(O)c1ccccc1", "(R)-methyl(phenyl)(propyl)silanol"],
  ])("%s", (smiles, name) => expect(written(smiles)).toBe(name));
});

it("a whole word in brackets after a letter is read", () => {
  const by = (smiles: string) => identity(smilesInput(smiles)).text;
  for (const [name, smiles] of [["O-methyl (S)-(benzenesulfonothioate)", "CO[S@](=O)(=S)c1ccccc1"], ["methyl (S)-[methyl(phenyl)phosphinate]", "CO[P@](C)(=O)c1ccccc1"]]) {
    const r = readName(name);
    expect("readings" in r && r.readings.map((x) => x.identity)).toEqual([by(smiles)]);
  }
});
