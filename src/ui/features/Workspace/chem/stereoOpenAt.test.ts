import { describe, expect, it } from "vitest";
import { drawnFromSmiles } from "./testdata/identityCases";
import { blockOf } from "./make3d";
import { blocksRead, leftByMeno } from "./menoIsomers";
import { openCentresAmong, stereoOpenOf, stereoOpenSaid } from "./fromSmiles";

/**
 * Which stereocentres the notice "n stereocentres not specified" counts, against what is known by hand of each SMILES: the places
 * (the SMILES's atoms, counted from 0) of the centres it leaves without a configuration, and the atoms of a page they are
 * once the structure is put down there, its atoms numbered on from some id.
 */
const FIRST_ID = 40;

/** The notice's centres of a SMILES: the words, and the ids of the atoms they are on a page the structure was put down on. */
function noticeOf(smiles: string) {
  const block = blockOf(drawnFromSmiles(smiles) as never);
  const read = blocksRead([block.molblock])!;
  const open = stereoOpenOf({ atoms: leftByMeno([block.molblock], read).left.atoms, bonds: [] });
  const added = drawnFromSmiles(smiles).atoms.map((_, k) => ({ id: FIRST_ID + k }));
  return { words: stereoOpenSaid(open), at: open?.at, ids: openCentresAmong(open, added) };
}

describe("the stereocentres a notice counts", () => {
  it("are the one centre left open among centres given", () => {
    // (C2 is given; C3, the second carbon of the diol, is not - the SMILES's atom 3)
    const n = noticeOf("C[C@H](O)C(O)C");
    expect(n.words).toBe("1 stereocentre not specified");
    expect(n.at).toEqual([3]);
    expect(n.ids).toEqual([FIRST_ID + 3]);
  });

  it("are the other one where the other is given", () => {
    const n = noticeOf("CC(O)[C@H](O)C");
    expect(n.words).toBe("1 stereocentre not specified");
    expect(n.ids).toEqual([FIRST_ID + 1]);
  });

  it("are every centre of a drawing with none given", () => {
    const n = noticeOf("CC(O)C(O)C");
    expect(n.words).toBe("2 stereocentres not specified");
    expect(n.ids).toEqual([FIRST_ID + 1, FIRST_ID + 3]);
  });

  it("are a ring's atom among a ring's given", () => {
    // (the methyl-bearing ring carbon is given, the one with the second methyl is atom 4)
    expect(noticeOf("C[C@H]1CCC(C)CC1").ids).toEqual([FIRST_ID + 4]);
  });

  it("are none where every centre is given, or where the atoms are not on the page yet", () => {
    expect(noticeOf("C[C@H](O)[C@H](O)C")).toMatchObject({ words: null, ids: [] });
    expect(openCentresAmong({ centres: 1, bonds: 0, at: [3] }, [])).toEqual([]);
  });
});
