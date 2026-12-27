import { describe, expect, it } from "vitest";
import { readSmiles as readOwn, SmilesError } from "../../../lib/chem/smiles";
import { SmilesNotRead } from "../../../lib/chem/smilesWhy";
import { fieldReadings, readSmiles, type GroupTyped } from "./quickAddSmiles";

// A half-sandwich complex's formula typed in Quick Add's field, its parts in any order: the star of Cp* is no place to join a group at.
const FORMULAS: [string, string][] = [
  ["[RhCp*Cl2]2", "C20H30Cl4Rh2"], ["[Cp*RhCl2]2", "C20H30Cl4Rh2"], ["[RhCl2Cp*]2", "C20H30Cl4Rh2"],
  ["[IrCp*Cl2]2", "C20H30Cl4Ir2"], ["[Cp*IrCl2]2", "C20H30Cl4Ir2"], ["Cp*RhCl2", "C10H15Cl2Rh"],
  ["[CpRuCl]4", "C20H20Cl4Ru4"], ["[Ru(p-cymene)Cl2]2", "C20H28Cl4Ru2"], ["[RuCl2(p-cymene)]2", "C20H28Cl4Ru2"],
];

describe("a complex's formula in the field", () => {
  for (const on of ["point", "atom", "bond"] as const)
    it(`is the compound by its formula, the field aimed at ${on === "atom" ? "an" : "a"} ${on}`, () => {
      const typed: GroupTyped = { on, draw: () => undefined };
      for (const [text, formula] of FORMULAS) {
        const { readings, refused } = fieldReadings(text, true, typed);
        expect(refused, text).toBeNull();
        expect(readings[0], text).toMatchObject({ as: "label", label: text, formula });
      }
    });

  it("not read, says what of it is not - not that it is a bad SMILES; a SMILES with a star that has a slip in it is still told so", async () => {
    const typed: GroupTyped = { on: "point", draw: () => undefined };
    expect(fieldReadings("[Cp*RhXq2]2", true, typed).refused).toEqual({ head: "Formula", headIsFormula: false, why: "Meno does not read \u201cXq\u201d in this formula." });
    expect(fieldReadings("*C(C", true, typed).refused).toMatchObject({ head: "SMILES" });
    const refusal = (smiles: string) => {
      try {
        readOwn(smiles);
      } catch (e) {
        if (e instanceof SmilesError) return new SmilesNotRead(e);
      }
      throw new Error(`${smiles} was read`);
    };
    expect(await readSmiles("[CpRhXq2]2", async () => Promise.reject(refusal("[CpRhXq2]2")), "Sketchkit")).toEqual({ error: "Meno does not read \u201cXq\u201d in this formula.", needs: null, place: { at: 5, length: 2 } });
  });
});
