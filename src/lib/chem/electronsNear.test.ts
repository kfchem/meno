import { describe, expect, it } from "vitest";
import { conjugated, eigen, electronsNear } from "./electronsNear";

/** A flat ring by hand, its sides `sides` long in order round it, a carbon at each corner with its hydrogen; its orders 2 and 1 in turn. */
const annulene = (sides: number[]) => {
  let [least, most] = [Math.max(...sides) / 2, sides.length * Math.max(...sides)];
  const turn = (l: number, r: number) => 2 * Math.asin(l / 2 / r);
  for (let k = 0; k < 60; k++) {
    const r = (least + most) / 2;
    if (sides.reduce((sum, l) => sum + turn(l, r), 0) > 2 * Math.PI) least = r;
    else most = r;
  }
  let way = 0;
  const at = sides.map((_, k) => (way += k ? turn(sides[k - 1], most) : 0));
  const n = sides.length;
  return {
    atoms: [...at.map((t) => ({ el: "C", x: most * Math.cos(t), y: most * Math.sin(t), z: 0 })), ...at.map((t) => ({ el: "H", x: (most + 1.09) * Math.cos(t), y: (most + 1.09) * Math.sin(t), z: 0 }))],
    bonds: [...sides.map((_, k) => ({ a: k, b: (k + 1) % n, order: k % 2 ? 1 : 2 })), ...sides.map((_, k) => ({ a: k, b: n + k, order: 1 }))],
  };
};
const none = (n: number) => new Array(n).fill(0);

describe("a matrix's own values", () => {
  it("a ring's and a chain's of ones: 2 cos(2 pi k / n), and 2 cos(pi k / (n + 1)), with vectors that make the matrix again", () => {
    for (const n of [2, 3, 6, 9, 14]) for (const closed of [true, false]) {
      if (closed && n < 3) continue;
      const m = Array.from({ length: n }, (_, i) => Float64Array.from({ length: n }, (_, j) => (Math.abs(i - j) === 1 || (closed && Math.abs(i - j) === n - 1) ? 1 : 0)));
      const { values, vectors } = eigen(m.map((row) => Float64Array.from(row)));
      const known = Array.from({ length: n }, (_, k) => 2 * Math.cos(closed ? (2 * Math.PI * k) / n : (Math.PI * (k + 1)) / (n + 1))).sort((p, q) => p - q);
      [...values].sort((p, q) => p - q).forEach((x, k) => expect(x, `${n} ${closed}`).toBeCloseTo(known[k], 9));
      m.forEach((row, i) => row.forEach((x, j) => expect([...values].reduce((sum, v, k) => sum + v * vectors[i][k] * vectors[j][k], 0)).toBeCloseTo(x, 9)));
    }
  });
});

describe("the lengths a conjugated part's electrons ask", () => {
  it("benzene's six alike, about 1.40; cyclooctatetraene's two kinds, its dianion's one", () => {
    const [benzene] = conjugated(...asked(annulene(none(6).map(() => 1.4))));
    benzene.expected(0)!.forEach((x) => expect(Math.abs(x - 1.397)).toBeLessThan(0.01));
    const [eight] = conjugated(...asked(annulene(none(8).map((_, k) => (k % 2 ? 1.47 : 1.34)))));
    const spread = (lengths: number[]) => Math.max(...lengths) - Math.min(...lengths);
    expect([spread(eight.expected(0)!) > 0.06, spread(eight.expected(2)!) < 0.01]).toEqual([true, true]);
    // (no more than two to an orbital)
    expect([benzene.expected(6) != null, benzene.expected(7), benzene.expected(-7)]).toEqual([true, null, null]);
  });

  it("tell a cyclooctatetraene from its dianion; of fewer bonds than five, or of a part too large, nothing is said", () => {
    const told = (sides: number[]) => { const m = annulene(sides); return electronsNear(m.atoms, m.bonds, none(m.atoms.length)).length; };
    expect([told(none(8).map((_, k) => (k % 2 ? 1.47 : 1.34))), told(none(8).map(() => 1.41))]).toEqual([0, 8]);
    expect([told([1.46, 1.46, 1.46, 1.46]), told(none(60).map(() => 1.4))]).toEqual([0, 0]);
    // (`among`: an atom that is no part of one)
    const m = annulene(none(8).map(() => 1.41));
    expect(electronsNear(m.atoms, m.bonds, none(16), (i) => i !== 0)).not.toContain(0);
  });
});

function asked(m: ReturnType<typeof annulene>): Parameters<typeof conjugated> {
  return [m.atoms, m.bonds, none(m.atoms.length)];
}
