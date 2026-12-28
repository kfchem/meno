/** What a stereoisomer is called, for a model to choose by (./choiceStereo): known compounds, the descriptors their names have. */
import { describe, expect, it } from "vitest";
import { choicesTold, choiceStereo } from "./choiceStereo";

describe("a choice's R and S, E and Z", () => {
  it.each([
    ["(S)-butan-2-ol", "CC[C@H](C)O", { "3": "S" }],
    ["(S)-ibuprofen", "CC(C)Cc1ccc(cc1)[C@H](C)C(O)=O", { "11": "S" }],
    ["(E)-but-2-ene", "C/C=C/C", { "2=3": "E" }],
    ["(Z)-but-2-ene", "C/C=C\\C", { "2=3": "Z" }],
    ["L-(+)-tartaric acid, 2R,3R", "O[C@H]([C@@H](O)C(O)=O)C(O)=O", { "2": "R", "3": "R" }],
    ["meso-tartaric acid, 2R,3S", "O[C@H]([C@H](O)C(O)=O)C(O)=O", { "2": "R", "3": "S" }],
    ["pentane-2,3,4-triol, 2S,3s,4R: its middle centre pseudoasymmetric", "C[C@H](O)[C@H](O)[C@@H](C)O", { "2": "S", "4": "s", "6": "R" }],
  ])("%s", (_name, smiles, stereo) => {
    expect(choiceStereo(smiles)).toEqual(stereo);
  });

  it("are none where nothing is given, or the text does not read; all worked out ahead are the same", async () => {
    expect([choiceStereo("CCO"), choiceStereo("C[C@H"), choiceStereo("every")]).toEqual([undefined, undefined, undefined]);
    const steroid = "CC(C)CCC[C@@H](C)[C@H]1CC[C@H]2[C@@H]3CC=C4C[C@@H](O)CC[C@]4(C)[C@H]3CC[C@]12C";
    await choicesTold([steroid, "CC[C@@H](C)O"]);
    // (cholesterol: 3S,8S,9S,10R,13R,14S,17R,20R)
    expect(Object.values(choiceStereo(steroid)!).sort().join("")).toBe("RRRRSSSS");
    expect(choiceStereo("CC[C@@H](C)O")).toEqual({ "3": "R" });
  });
});
