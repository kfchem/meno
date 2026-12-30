// Three long chains and one more group on one carbon (./threeChains): two level in one line, the third up and level over them, the group beside it.
import { describe, expect, it } from "vitest";
import { layout2D, type LayoutInput } from "./engine";

/** A carbon with a chain of carbons of each length, and one atom of `el` more. */
function carbinol(lengths: readonly number[], el: string): LayoutInput {
  const atoms = [{ el: "C" }];
  const bonds: LayoutInput["bonds"][number][] = [];
  for (const n of lengths) {
    for (let i = 0; i < n; i++) {
      atoms.push({ el: "C" });
      bonds.push({ a: i ? atoms.length - 2 : 0, b: atoms.length - 1, order: 1 });
    }
  }
  atoms.push({ el });
  return { atoms, bonds: [...bonds, { a: 0, b: atoms.length - 1, order: 1 }] };
}

/** The atoms on one level line, by how high each is over the carbon, in bonds; and whether every bond is on the lattice of 30 degrees. */
function drawn(lengths: readonly number[], el: string) {
  const input = carbinol(lengths, el);
  const { x, y } = layout2D(input);
  const at = x.map((v, i) => ({ x: v, y: y[i] }));
  const long = Math.hypot(at[1].x - at[0].x, at[1].y - at[0].y);
  const high = at.map((p) => (p.y - at[0].y) / long);
  const lattice = input.bonds.every((b) => {
    const t = (Math.atan2(at[b.b].y - at[b.a].y, at[b.b].x - at[b.a].x) * 180) / Math.PI / 30;
    return Math.abs(t - Math.round(t)) < 0.01;
  });
  let from = 1;
  const chains = lengths.map((n) => high.slice(from, (from += n)));
  const level = chains.filter((c) => Math.max(...c) - Math.min(...c) < 0.51);
  const inLine = level.filter((c) => c.every((h) => Math.abs(h) < 0.51));
  return { level: level.length, inLine: inLine.length, lattice };
}

describe("three long chains and one group more on a carbon", () => {
  it.each([
    ["trioctylmethanol", [8, 8, 8], "O"],
    ["tributylmethanol", [4, 4, 4], "O"],
    ["chains of ten, eight and six, a chlorine", [10, 8, 6], "Cl"],
    ["7-hexyl-7-methyltridecane", [6, 6, 6], "C"],
  ] as [string, number[], string][])("%s: each chain level, two of them in one line, every bond on the lattice", (_, lengths, el) => {
    expect(drawn(lengths, el)).toEqual({ level: 3, inLine: 2, lattice: true });
  });
  it("short groups are none: triethylmethanol and tripropylmethanol are no such drawing", () => {
    for (const lengths of [[2, 2, 2], [3, 3, 3]]) expect(drawn(lengths, "O").inLine).toBeLessThan(2);
  });
});
