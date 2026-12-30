import { describe, expect, it } from "vitest";
import { STYLE_PRESETS } from "../../../../lib/chem/style";
import type { Model } from "../store/types";
import { namedArriving } from "./namedArriving";
import { partFormula } from "./formulasWritten";
import { labelsDrawnOut } from "./identityOf";
import { measured } from "../../../../testing/timeouts";

const typed = (label: string): Promise<Model> => namedArriving(label, STYLE_PRESETS[0].style);

/** How many compounds are drawn: pieces joined by no bond. */
function compounds(m: Model): number {
  const at = new Map(m.atoms.map((a) => [a.id, a.id]));
  const root = (i: number): number => (at.get(i) === i ? i : root(at.get(i)!));
  for (const b of m.bonds) for (const e of [b.a, ...(b.endpoints ?? [])]) at.set(root(e), root(b.b));
  return new Set(m.atoms.map((a) => root(a.id))).size;
}

describe("a compound of two metals typed", () => {
  it("is put down as one compound, its metals held by its four acetates: Mo2(OAc)4, Rh2(OAc)4, Cu2(OAc)4(H2O)2", async () => {
    for (const [label, formula, between] of [["Mo2(OAc)4", "C8H12Mo2O8", "quadruple"], ["Rh2(OAc)4", "C8H12O8Rh2", 1], ["Cu2(OAc)4(H2O)2", "C8H16Cu2O10", null]] as const) {
      const m = await typed(label);
      expect(compounds(m), label).toBe(1);
      expect(partFormula(labelsDrawnOut(m)), label).toBe(formula);
      const metals = new Set(m.atoms.filter((a) => ["Mo", "Rh", "Cu"].includes(a.el)).map((a) => a.id));
      const bond = m.bonds.find((b) => metals.has(b.a) && metals.has(b.b));
      expect(bond ? (bond.quadruple ? "quadruple" : bond.order) : null, label).toBe(between);
    }
  }, measured(1_300));

  it("is put down as its words, its formula known, where the formula does not say what holds its metals", async () => {
    for (const [label, formula] of [["Fe3(CO)12", "C12Fe3O12"], ["Ru2(OAc)4Cl", "C8H12ClO8Ru2"], ["Pd2(dba)3", "C51H42O3Pd2"]]) {
      const m = await typed(label);
      expect(m.atoms.map((a) => a.el), label).toEqual([label]);
      expect(m.bonds, label).toEqual([]);
      expect(partFormula(labelsDrawnOut(m)), label).toBe(formula);
    }
  });
});
