import { describe, expect, it } from "vitest";
import { readSmiles } from "./smiles";
import { SmilesError } from "./smilesError";
import { endedOnce, notReadSaid, ordinal, SmilesNotRead } from "./smilesWhy";

/** What is said of a SMILES Meno's own reader refuses: its words, after "This SMILES could not be read:" (`notReadSaid`); none where it reads. */
function said(smiles: string): string | null {
  try {
    readSmiles(smiles);
    return null;
  } catch (e) {
    if (!(e instanceof SmilesError)) throw e;
    return notReadSaid(e);
  }
}

describe("why a SMILES cannot be read, in Meno's words", () => {
  it("says which ring is left open", () => {
    expect(said("C1CCCC")).toBe("This SMILES could not be read: a ring is left open: 1 is opened and not closed.");
    expect(said("C1CC2CC1")).toContain("2 is opened and not closed");
    expect(said("C%12CCC")).toContain("%12 is opened and not closed");
    // (OpenSMILES writes a ring bond past 9 as % and two digits: no more)
    expect(said("C%(123)CC")).toContain("% is followed by two digits: %12");
  });

  it("says a parenthesis or bracket is not closed, or closes none", () => {
    expect(said("CC(C")).toContain("a ( is not closed");
    expect(said("CC)C")).toContain("a ) closes no (");
    expect(said("[Na+].[Cl-")).toContain("a [ is not closed");
    expect(said("C]")).toContain("a ] closes no [");
  });

  it("says which atom has too many bonds, with its charge", () => {
    expect(said("C(C)(C)(C)(C)C")).toContain("its 1st atom, C, has 5 bonds, more than it can take");
    expect(said("OO=O")).toContain("its 2nd atom, O, has 3 bonds");
    expect(said("C[O-](C)C")).toContain("its 2nd atom, O-, has 3 bonds");
  });

  it("says a formula is one, and what a SMILES for it is where that reads", () => {
    for (const [formula, smiles] of [
      ["SnCl4", "Cl[Sn](Cl)(Cl)Cl"],
      ["CCl4", "ClC(Cl)(Cl)Cl"],
      ["AlCl3", "Cl[Al](Cl)Cl"],
      ["FeCl3", "Cl[Fe](Cl)Cl"],
      ["BF3", "FB(F)F"],
      ["MgCl2", "[Mg+2].[Cl-].[Cl-]"],
      ["CaCl2", "[Ca+2].[Cl-].[Cl-]"],
      ["BaBr2", "[Ba+2].[Br-].[Br-]"],
      // (iodine heptafluoride: an I of seven bonds Meno reads, as it reads P(V) and S(VI))
      ["IF7", "FI(F)(F)(F)(F)(F)F"],
    ]) {
      expect(said(formula)).toContain(`it reads like a formula; a SMILES for it is ${smiles}`);
    }
    // (no such compound, or none a halide of one atom: an example only)
    for (const formula of ["NaCl2", "KCl3", "MgCl3", "C6H6", "H2O", "Fe2O3", "CO2"]) {
      expect(said(formula)).toContain("it reads like a formula; a SMILES writes the atoms and how they are bonded");
    }
    // (an element twice, or no count past one: as a SMILES still)
    expect(said("CC2")).toContain("a ring is left open: 2 is opened and not closed");
    expect(said("NaCl")).toContain("Na is written in brackets: [Na]");
  });

  it("says what is no element, and what wants brackets", () => {
    expect(said("[Xx]")).toContain("Xx is not an element");
    expect(said("hello")).toContain("h is not an element");
    expect(said("Fe")).toContain("Fe is written in brackets: [Fe]");
    expect(said("[1]")).toContain("[1] names no element");
  });

  it("ends each sentence on one mark: a full stop added only where none ends it", () => {
    expect(endedOnce("a ring is left open")).toBe("a ring is left open.");
    expect(endedOnce("is a charge or an H missing?")).toBe("is a charge or an H missing?");
    expect(endedOnce("it ends so.")).toBe("it ends so.");
    expect(endedOnce("it ends so!")).toBe("it ends so!");
  });

  it("says an aromatic ring cannot alternate, ending on its question's own mark - no full stop after it", () => {
    expect(said("c1cccc1")).toBe("This SMILES could not be read: its aromatic ring of 5 atoms (1, 2, 3, 4 and 5) cannot have alternating double bonds: is a charge or an H missing?");
    // (a why that says, not asks, ends with a full stop)
    expect(said("[Xx]")).toMatch(/Xx is not an element[^.?!]*\.$/);
  });

  it("says an aromatic atom is in no ring, or an element was written without its brackets", () => {
    expect(said("Cc")).toContain("its 2nd atom, c, is written aromatic, in lowercase, but is in no ring");
    expect(said("c1ccccc1o")).toContain("its 7th atom, o, is written aromatic");
    for (const [smiles, pair] of [["Co", "Co"], ["CsF", "Cs"], ["Pb", "Pb"], ["CCo", "Co"]]) {
      expect(said(smiles)).toContain(`${pair} is written in brackets: [${pair}]`);
    }
  });

  it("says hydrogens are left out, and that it is empty", () => {
    expect(said("CH3CH2OH")).toContain("H is left out of a SMILES");
    expect(said("  ")).toBe("This SMILES could not be read: it is empty.");
  });

  it("says nothing of a SMILES that reads; of one refused, where - the characters at fault, carried with its words (SmilesNotRead)", () => {
    expect(said("CCCC")).toBeNull();
    const refused = (smiles: string) => {
      try {
        readSmiles(smiles);
      } catch (e) {
        return new SmilesNotRead(e as SmilesError);
      }
      throw new Error(`${smiles} read`);
    };
    const e = refused("CC(C");
    expect([e.name, e.message, e.at, e.length]).toEqual(["SmilesNotRead", "This SMILES could not be read: a ( is not closed.", 2, 1]);
    expect(e).toBeInstanceOf(Error);
    // (an atom's bracket, the whole of it; a space and what follows, where text after one is refused)
    expect([refused("C[O-](C)C").at, refused("C[O-](C)C").length]).toEqual([1, 4]);
    expect([refused("CCO ethanol").at, refused("CCO ethanol").length]).toEqual([3, 1]);
  });

  it("counts in English", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111, 112].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "23rd", "101st", "111th", "112th"]);
  });
});
