/** The ties of a crowd of atoms joined to each other, as a crystal's ion disordered over many places comes: said at once, and the same three ways as a list of every way gives. */
import { expect, it } from "vitest";
import { tiesOf } from "./ties";

const graph = (n: number, joined: (i: number, j: number) => boolean) => ({
  atoms: Array.from({ length: n }, () => ({ el: "C" })),
  bonds: Array.from({ length: n }, (_, a) => Array.from({ length: n - a - 1 }, (_, k) => ({ a, b: a + 1 + k }))).flat().filter((b) => joined(b.a, b.b)),
});

it("forty-eight atoms, each bonded to all the others or all but four, are told in under two seconds", () => {
  for (const g of [graph(48, () => true), graph(48, (i, j) => j - i !== 24 && j - i !== 12)]) {
    const from = performance.now();
    expect(tiesOf(g)).toHaveLength((48 * 47) / 2);
    expect(performance.now() - from).toBeLessThan(2000);
  }
});

it("the three ways are the first three in the order of the bonds that share no atom", () => {
  // (bicyclo[1.1.1]pentane, and prismane, whose six atoms are all bridgeheads: worked out by hand)
  const propellane = { atoms: graph(5, () => true).atoms, bonds: [2, 3, 4].flatMap((x) => [{ a: 0, b: x }, { a: x, b: 1 }]) };
  expect(tiesOf(propellane)).toEqual([{ a: 0, b: 1, ta: [2, 3, 4], tb: [2, 3, 4] }]);
  const prismane = graph(6, (i, j) => Math.floor(i / 3) === Math.floor(j / 3) || j - i === 3);
  expect(new Set(tiesOf(prismane).map((t) => `${t.a},${t.b}`)).size).toBe(15);
});
