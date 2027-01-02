import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { factsOf } from "./facts";
import { vonBaeyer } from "./vonBaeyer";

// The descriptor written from Meno's numbering is the name's (foundation part 16, section C: the 2013 recommendations' P-23 examples, and
// Meno's plain cases, M).
const descriptorOf = (smiles: string) => {
  const g = fromSmiles(smiles);
  const f = factsOf(g);
  const all = g.atoms.map((_, i) => i);
  const r = vonBaeyer(all, (a) => f.around[a]);
  return [...new Set(r!.map((x) => x.descriptor))];
};

describe("von Baeyer descriptors", () => {
  it.each([
    ["C1CC2CCC1C2", "bicyclo[2.2.1]"],
    ["C1CC2CC(C1)C2", "bicyclo[3.1.1]"],
    ["C1CC2CC(C1)CC2", "bicyclo[3.2.1]"],
    ["C1CCC2CCC2C1", "bicyclo[4.2.0]"],
    ["C1C2CC3C1C3C2", "tricyclo[2.2.1.0(2,6)]"],
    ["C1C2CC3CC1CC(C2)C3", "tricyclo[3.3.1.1(3,7)]"],
    ["C12C3C4C1C5C2C3C45", "pentacyclo[4.2.0.0(2,5).0(3,8).0(4,7)]"],
    // (the text's own: two secondary bridges, and the forms the rules turn down)
    ["C12C3CCC(CC3)C(CC2)CC1", "tricyclo[4.2.2.2(2,5)]"],
    ["C1CC2CC1C1CCCC2C1", "tricyclo[4.3.1.1(2,5)]"],
    ["C12C(C3)C4C3CC4C(CC2)CCC1", "tetracyclo[5.3.2.1(2,4).0(3,6)]"],
    ["C12CC3CCC1CC3CC2", "tricyclo[4.4.0.0(3,8)]"],
    // (P-23.2.6.3: the dependent bridge last, though it is the longer; P-23.2.6.4.1, P-23.2.6.4.2: the order of bridges on one atom)
    ["C12CC3CCCCC(CC(C4)C3)CCCCC4CC(CCCC2)CCC5CC5CC1", "pentacyclo[13.7.4.3(3,8).0(18,20).1(13,28)]"],
    ["C12C3C4CCC(C3)(CC4)CC(CCC1)CCC2", "tetracyclo[6.3.3.2(3,6).1(2,6)]"],
    ["C12CC3(C4)CCCC4(CC3)CC(CCCC1)CCC2", "tetracyclo[7.4.3.2(3,7).1(3,7)]"],
  ])("%s is %s", (smiles, name) => {
    expect(descriptorOf(smiles)).toEqual([name]);
  });
});

describe("a system asked again", () => {
  // (six rings of six in a large one, joined by single atoms at 1 and 4)
  const bonds: [number, number][] = Array.from({ length: 6 }, (_, k) => k * 7).flatMap((f) => [...[0, 1, 2, 3, 4, 5].map((i): [number, number] => [f + i, f + ((i + 1) % 6)]), [f + 3, f + 6], [f + 6, (f + 7) % 42]]);
  const near = Array.from({ length: 42 }, (_, i) => bonds.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : [])));
  const atoms = near.map((_, i) => i);
  it("is numbered once, and what is done with its numbers changes nothing for the next", () => {
    const timed = () => { const from = performance.now(); const made = vonBaeyer(atoms, (a) => near[a])!; return { made, ms: performance.now() - from }; };
    const first = timed();
    expect(first.made[0].descriptor).toBe("heptacyclo[26.2.2.2(3,6).2(8,11).2(13,16).2(18,21).2(23,26)]");
    const order = [...first.made[0].order];
    first.made[0].order.reverse();
    const second = timed();
    expect(second.made[0].order).toEqual(order);
    expect(second.ms).toBeLessThan(first.ms / 4);
  });
});
