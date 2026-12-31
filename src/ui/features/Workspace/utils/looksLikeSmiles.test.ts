// A text taken for a SMILES, a reaction's among them (./looksLikeSmiles).
import { describe, expect, it } from "vitest";
import { joinedSmiles, looksLikeSmiles, readsAsReaction, smilesAtoms } from "./looksLikeSmiles";

describe("a reaction SMILES in a text", () => {
  it("is taken for one, a metal's lent bond and the block after it with it", () => {
    expect(["CCO>>CC=O", "CCO>O>CC=O", "N->[Pt](Cl)Cl>>N", "C[C@H](F)Cl>>CC |&1:1|"].map(looksLikeSmiles)).toEqual([true, true, true, true]);
    expect(["CCO>>CC=O", ">>CCO", "NCC.Cl>>NCC |f:0.1|"].map(readsAsReaction)).toEqual([true, true, true]);
    expect(["CCO", "CCO>CC=O", ">>95%", ">>", "C>>C>>C", "I->II", "CCO>>C1CC"].map(readsAsReaction)).toEqual(Array(7).fill(false));
    expect(["CCO", "CCO>O>CC=O", "CCO>>C1CC", ">>"].map((t) => smilesAtoms(t))).toEqual([3, 7, 0, 0]);
  });

  it("broken over two lines by one of its > is joined, whatever the lines are alone, and two of them are not", () => {
    expect(joinedSmiles("CCO>>\nCC=O")).toBe("CCO>>CC=O");
    expect(joinedSmiles("CCO>O\n>CC=O")).toBe("CCO>O>CC=O");
    expect(joinedSmiles("CCO>>CC(=\nO)C")).toBe("CCO>>CC(=O)C");
    expect(joinedSmiles("CCO>>CC=O\nCC=O>>CCO")).toBeNull();
    expect(joinedSmiles("CCO>>\n>>CCO")).toBeNull();
    expect(joinedSmiles("CCO\nCCN")).toBeNull();
  });
});
