// What is counted of a drawing with its labels written out (./writtenOut) is what a file of it holds, with nothing laid out for it.
import { describe, expect, it } from "vitest";
import { chargesWritten, countedDrawn, overBondedDrawn, writtenElements, type WriterModel } from "./writtenOut";

const at = (id: number, el: string, x = 0, charge?: number) => ({ id, el, x, y: 0, ...(charge ? { charge } : {}) });
const sandwich: WriterModel = { atoms: [at(1, "Fe"), at(2, "Cp", 2), at(3, "Cp", -2)], bonds: [{ a: 1, b: 2, order: 1 }, { a: 1, b: 3, order: 1 }] };

describe("a drawing counted with its labels written out", () => {
  it("has each ligand's atoms where its label stands: none is laid out", () => {
    const { atoms, at: of, stars } = countedDrawn(sandwich);
    // (ferrocene: the iron, two rings of five carbons, and a star at each ring's centre)
    expect(atoms.filter((a) => a.el === "C")).toHaveLength(10);
    expect(stars.size).toBe(2);
    const place = new Map(sandwich.atoms.map((a) => [a.id, a.x]));
    expect(atoms.map((a) => a.x)).toEqual(of.map((id) => place.get(id)));
  });

  it("marks no carbon of a sandwich, and one of five bonds beside it", () => {
    expect([...overBondedDrawn(sandwich)]).toEqual([]);
    const five = { atoms: [...sandwich.atoms, at(10, "C", 9), ...[11, 12, 13, 14, 15].map((id) => at(id, "F", id))], bonds: [...sandwich.bonds, ...[11, 12, 13, 14, 15].map((b) => ({ a: 10, b, order: 1 as const }))] };
    expect([...overBondedDrawn(five).keys()]).toEqual([10]);
  });

  it("gives a label the element it is bonded by, and the charge of its atoms together", () => {
    const m: WriterModel = { atoms: [at(1, "C"), at(2, "NMe3", 1.5, 1), at(3, "OMe", -1.5)], bonds: [{ a: 1, b: 2, order: 1 }, { a: 1, b: 3, order: 1 }] };
    expect([...writtenElements(m)]).toEqual([[1, "C"], [2, "N"], [3, "O"]]);
    expect([...chargesWritten(m)]).toEqual([[2, 1]]);
  });

  it("reads a ligand named only in a complex as it is bound there: a benzylidene's carbon on its metal", () => {
    expect([...writtenElements({ atoms: [at(1, "Pd"), at(2, "=CHPh", 1.5)], bonds: [{ a: 1, b: 2, order: 2 }] })]).toEqual([[1, "Pd"], [2, "C"]]);
  });

  it("gives a formula that does not say how its ligands lie no charge of its atoms: a file has it as words", () => {
    expect([...chargesWritten({ atoms: [at(1, "cis-[Co(en)2Cl2]+")], bonds: [] })]).toEqual([]);
    expect([...chargesWritten({ atoms: [at(1, "BF4-")], bonds: [] })]).toEqual([[1, -1]]);
  });
});
