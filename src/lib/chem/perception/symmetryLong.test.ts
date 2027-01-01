/** A long chain of rings each of whose two arms are alike: each ring chooses by itself, and the search is as long as the chain, not twice as long for each ring more. */
import { expect, it } from "vitest";
import { canonicalSearched, type SymmetryInput } from "./symmetry";

/** H2N-(C6H10-O)n-H, rings joined at 1 and 4, each cis or trans as `cis` says; its atoms numbered from the one end or from the other. */
function chain(cis: readonly boolean[], backwards = false): SymmetryInput {
  const n = 7 * cis.length + 1;
  const at = (i: number) => (backwards ? n - 1 - i : i);
  const atoms: SymmetryInput["atoms"][number][] = new Array(n);
  const bonds: { a: number; b: number; order: number }[] = [];
  atoms[at(0)] = { el: "N", hs: 2 };
  cis.forEach((same, k) => {
    const c = [1, 2, 3, 4, 5, 6].map((i) => at(7 * k + i));
    const [before, o] = [at(7 * k), at(7 * k + 7)];
    c.forEach((x, i) => bonds.push({ a: x, b: c[(i + 1) % 6], order: 1 }));
    bonds.push({ a: before, b: c[0], order: 1 }, { a: c[3], b: o, order: 1 });
    [1, 2, 4, 5].forEach((i) => (atoms[c[i]] = { el: "C", hs: 2 }));
    // (seen along the ring from each end, its two arms in turn: turned over at one end alone, cis becomes trans)
    atoms[c[0]] = { el: "C", hs: 1, tetra: { neighbours: [c[1], c[5], before, -1], volume: 1 } };
    atoms[c[3]] = { el: "C", hs: 1, tetra: { neighbours: [c[2], c[4], o, -1], volume: same ? 1 : -1 } };
    atoms[o] = { el: "O", hs: k === cis.length - 1 ? 1 : 0 };
  });
  return { atoms, bonds };
}
const ways = [true, false, false, true, false, true, true, true, false, false, true, false, true, false, false, true];

it("sixteen such rings in a row are searched to the end, and written the same from either end", () => {
  const [a, b] = [canonicalSearched(chain(ways)), canonicalSearched(chain(ways, true))];
  expect([a.complete, b.complete]).toEqual([true, true]);
  expect(b.text).toBe(a.text);
  expect(Math.max(a.steps, b.steps)).toBeLessThan(400);
});

it("one ring of them the other way is another structure", () => {
  const { text } = canonicalSearched(chain(ways));
  for (const k of [0, 7, 15]) expect(canonicalSearched(chain(ways.map((w, i) => (i === k ? !w : w)))).text).not.toBe(text);
});

it("each ring's two arms turned over together is no symmetry, and none is told", () => {
  expect(canonicalSearched(chain(ways)).automorphisms.filter((g) => g.some((x, i) => x !== i))).toEqual([]);
});
