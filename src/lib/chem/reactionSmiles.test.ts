// A reaction SMILES read into its compounds (./reactionSmiles). The forms are the Daylight Theory Manual's, chapter 3.5; every other
// SMILES here is a textbook reaction's, written by hand.
import { describe, expect, it } from "vitest";
import { isReactionSmiles, readReactionSmiles, REACTION_SIDES, type ReactionRead } from "./reactionSmiles";
import { readSmiles, SmilesError } from "./smiles";

/** Each side's compounds by their SMILES. */
const sides = (text: string, options?: Parameters<typeof readReactionSmiles>[1]): string[][] => of(readReactionSmiles(text, options));
const of = (r: ReactionRead) => REACTION_SIDES.map((s) => r[s].map((c) => c.smiles));
const refusal = (text: string, options?: Parameters<typeof readReactionSmiles>[1]) => {
  try {
    readReactionSmiles(text, options);
    return null;
  } catch (e) {
    if (!(e instanceof SmilesError)) throw e;
    return { code: e.code, at: e.at, length: e.length, why: e.message };
  }
};

describe("a reaction SMILES", () => {
  it("is told from a structure's by its two >, outside brackets and lent bonds", () => {
    expect(["CCO>>CC=O", "CCO>[Cr]>CC=O", ">>CCO", "CCO>>", ">O>", "A>>B", "C>>C>>C", ">>"].map(isReactionSmiles)).toEqual(Array(8).fill(true));
    expect(["CCO", "CCO>CC=O", "N->[Pt]", "Cl[Pt](Cl)(<-N)<-N", "T > 80 C >> x", "", "I->II"].map(isReactionSmiles)).toEqual(Array(7).fill(false));
    // (a lent bond's > is none of a reaction's, however many there are)
    expect(isReactionSmiles("N->[Pd]Cl.N->[Pd]Cl")).toBe(false);
    expect(sides("N->[Pt](Cl)Cl>>N.Cl[Pt]Cl")).toEqual([["N->[Pt](Cl)Cl"], [], ["N", "Cl[Pt]Cl"]]);
  });

  it("gives each side's compounds in their order", () => {
    expect(sides("C=CCBr>>C=CCI")).toEqual([["C=CCBr"], [], ["C=CCI"]]);
    expect(sides("CC(O)=O.OCC>OS(O)(=O)=O>CC(=O)OCC.O")).toEqual([["CC(O)=O", "OCC"], ["OS(O)(=O)=O"], ["CC(=O)OCC", "O"]]);
  });

  it("takes a side with nothing in it, and not all three", () => {
    expect(sides("CCO>>")).toEqual([["CCO"], [], []]);
    expect(sides(">>CCO")).toEqual([[], [], ["CCO"]]);
    expect(sides(">O>")).toEqual([[], ["O"], []]);
    expect(refusal(">>")).toMatchObject({ code: "empty", at: 0, length: 2 });
  });

  it("has a salt's ions as one compound where they stand side by side and add up to nothing", () => {
    expect(sides("C=CCBr.[Na+].[I-]>CC(=O)C>C=CCI.[Na+].[Br-]")).toEqual([["C=CCBr", "[Na+].[I-]"], ["CC(=O)C"], ["C=CCI", "[Na+].[Br-]"]]);
    expect(sides("[Na+].[Na+].[O-]C([O-])=O.[K+].[OH-]>>O")[0]).toEqual(["[Na+].[Na+].[O-]C([O-])=O", "[K+].[OH-]"]);
    // (an ion alone, and ions with a compound between them, are not put together; nor is a zwitterion with an ion)
    expect(sides("[OH-].CBr>>CO.[Br-]")).toEqual([["[OH-]", "CBr"], [], ["CO", "[Br-]"]]);
    expect(sides("[Na+].CCO.[Cl-]>>O")[0]).toEqual(["[Na+]", "CCO", "[Cl-]"]);
    expect(sides("[NH3+]CC([O-])=O.[Na+]>>O")[0]).toEqual(["[NH3+]CC([O-])=O", "[Na+]"]);
  });

  it("keeps two parts one ring number bonds as one compound, and cuts at no dot in parentheses", () => {
    expect(sides("C1.O.C1>>C(.O)C.N")).toEqual([["C1.C1", "O"], [], ["C(.O)C", "N"]]);
  });

  it("keeps the numbers of its atoms", () => {
    const r = readReactionSmiles("[CH3:1][Br:2].[OH-:3]>>[CH3:1][OH:3].[Br-:2]");
    expect(REACTION_SIDES.map((s) => r[s].map((c) => c.read.atoms.map((a) => a.cls)))).toEqual([[[1, 2], [3]], [], [[1, 3], [2]]]);
  });

  it("refuses a chain of steps, saying what one is", () => {
    expect(refusal("C>>CC>>CCC")).toEqual({
      code: "reaction",
      at: 5,
      length: 1,
      why: "a reaction SMILES is one reaction, reactants>agents>products, with two > in it, and this has 4: give its steps one at a time",
    });
  });

  it("gives a fault its side, and its place in the whole text", () => {
    expect(refusal("CCO>>CC=")).toEqual({ code: "bond-nothing", at: 7, length: 1, why: "in its products, the = at character 8 joins no atom" });
    expect(refusal(" CCO>C1CC>CC")).toMatchObject({ code: "ring-open", at: 6, why: expect.stringMatching(/^in its agents, /) });
    expect(refusal("CC(>>C")).toMatchObject({ at: 2, why: expect.stringMatching(/^in its reactants, /) });
    // (a ring number does not go across a >)
    expect(refusal("C1>>C1")).toMatchObject({ code: "ring-open", at: 1 });
  });

  it("refuses text after it where that is asked, and not else", () => {
    expect(refusal("CCO>>CC=O oxidation")).toEqual({ code: "space", at: 9, length: 1, why: "there is a space after character 9; a SMILES has none" });
    expect(sides("CCO>>CC=O oxidation", { after: "ignore" })).toEqual([["CCO"], [], ["CC=O"]]);
    expect(refusal("CCO>>CC=O |f:0.1|")).toMatchObject({ code: "space", at: 9 });
  });

  it("reads the block after it: its parts put together, and each compound what is said of its own atoms", () => {
    const read = (text: string) => sides(text, { block: true });
    expect(read("NCC.Cl.O>>NCC |f:0.1|")).toEqual([["NCC.Cl", "O"], [], ["NCC"]]);
    expect(read("[Na+].[Cl-].Cl.NCC>O.O>NCC |f:2.3,4.5|")).toEqual([["[Na+]", "[Cl-]", "Cl.NCC"], ["O.O"], ["NCC"]]);
    // (atoms counted through the whole text)
    expect(read("CC(F)Cl>O>C[C@H](F)Cl.C[C@@H](O)F |&1:6,o1:10|")).toEqual([["CC(F)Cl"], ["O"], ["C[C@H](F)Cl |&1:1|", "C[C@@H](O)F |o1:1|"]]);
    expect(read("*C>>*O |$_R1;;X;$|")).toEqual([["*C |$_R1;$|"], [], ["*O |$X;$|"]]);
    expect(readReactionSmiles("C>>O |(0,0,;1,1,)|", { block: true }).unshown).toBe("Not drawn, of what the text says between its bars: the layout.");
    expect(refusal("C.O>>O |f:1.2|", { block: true })).toMatchObject({ code: "reaction", at: 7, length: 7 });
    expect(refusal("C.O>>O |f:1.3|", { block: true })).toMatchObject({ code: "block", why: "between its bars it names part 3, counted from 0, and it has 3" });
    expect(refusal("C.O>>O |f:0.1,1.0|", { block: true })).toMatchObject({ code: "block" });
    expect(refusal("C.O>>O |&1:3|", { block: true })).toMatchObject({ code: "block" });
  });

  it("leaves a structure's reader as it was: a > is no part of a structure's SMILES", () => {
    expect(() => readSmiles("CCO>>CC=O")).toThrow("the > at character 4 is not part of a SMILES");
  });
});
