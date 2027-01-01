import { expect, it } from "vitest";
import { heavyAtomsKept } from "./heavyAtoms";
import type { Model } from "../store/types";

it("a structure is counted once while its atoms and bonds are the same ones, and anew where one of them is another", () => {
  const atom = (id: number, el: string) => ({ id, el, x: id, y: 0, r: 0 });
  const [a, b, c] = [atom(1, "C"), atom(2, "C"), atom(3, "OMe")];
  const bonds = [{ id: 1, a: 1, b: 2, order: 1 }, { id: 2, a: 2, b: 3, order: 1 }];
  const of = (atoms: object[], joined: object[] = bonds) => heavyAtomsKept({ atoms: [...atoms], bonds: [...joined] } as Model);
  const first = of([a, b, c]);
  expect([...first].sort()).toEqual([["C", 3], ["O", 1]]);
  expect(of([a, b, c])).toBe(first);
  // (the last atom another, one atom fewer, a bond another)
  expect([...of([a, b, atom(3, "Cl")])].sort()).toEqual([["C", 2], ["Cl", 1]]);
  expect([...of([a, b])]).toEqual([["C", 2]]);
  const again = of([a, b, c]);
  expect(of([a, b, c], [bonds[0], { ...bonds[1] }])).not.toBe(again);
});
