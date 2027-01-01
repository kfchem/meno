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

  it("furan's and quinone's, as they are known, within 0.025 angstroms, and pyrrole's within 0.01", () => {
    // (a ring of `els`, its bonds `sides`; an oxygen on each of `oxo`, a hydrogen on the others but an O)
    const ring = (els: string[], sides: number[], orders: number[], oxo: number[] = []) => {
      const m = annulene(sides);
      const n = els.length;
      return { atoms: m.atoms.map((a, i) => ({ ...a, el: i < n ? els[i] : oxo.includes(i - n) ? "O" : "H", ...(oxo.includes(i - n) ? { x: (a.x * 1.13), y: (a.y * 1.13) } : {}) })).filter((_, i) => i < n || els[i - n] !== "O"), bonds: m.bonds.map((b, k) => ({ ...b, order: k < n ? orders[k] : oxo.includes(k - n) ? 2 : 1 })).filter((b) => b.b < n || els[b.a] !== "O").map((b) => (b.b >= n && els[0] === "O" ? { ...b, b: b.b - 1 } : b)) };
    };
    const furan = ring(["O", "C", "C", "C", "C"], [1.362, 1.361, 1.431, 1.361, 1.362], [1, 2, 1, 2, 1]);
    const [f] = conjugated(furan.atoms, furan.bonds, none(furan.atoms.length));
    [1.362, 1.361, 1.431, 1.361, 1.362].forEach((x, k) => expect(Math.abs(f.expected(0)![k] - x), `furan ${k}`).toBeLessThan(0.025));
    const pyrrole = ring(["N", "C", "C", "C", "C"], [1.37, 1.382, 1.417, 1.382, 1.37], [1, 2, 1, 2, 1]);
    const [p] = conjugated(pyrrole.atoms, pyrrole.bonds, none(pyrrole.atoms.length));
    [1.37, 1.382, 1.417, 1.382, 1.37].forEach((x, k) => expect(Math.abs(p.expected(0)![k] - x), `pyrrole ${k}`).toBeLessThan(0.01));
    const quinone = ring(["C", "C", "C", "C", "C", "C"], [1.481, 1.344, 1.481, 1.481, 1.344, 1.481], [1, 2, 1, 1, 2, 1], [0, 3]);
    const [q] = conjugated(quinone.atoms, quinone.bonds, none(quinone.atoms.length));
    [1.481, 1.344, 1.481, 1.481, 1.344, 1.481].forEach((x, k) => expect(Math.abs(q.expected(0)![k] - x), `quinone ${k}`).toBeLessThan(0.025));
  });

  it("an allene's middle carbon has an orbital to each side, a ketene's oxygen a pair in the other's plane: an even number of electrons", () => {
    const at = (el: string, x: number, y: number) => ({ el, x, y, z: 0 });
    const line = (last: string, beyond: boolean) => conjugated(
      [at("C", 0, 0), at("C", 1.31, 0), at(last, 2.6, 0), at("H", -0.5, 0.9), at("C", -0.7, -1.3), ...(beyond ? [at("C", 3.3, 1.3)] : [])],
      [{ a: 0, b: 1, order: 2 }, { a: 1, b: 2, order: 2 }, { a: 0, b: 3, order: 1 }, { a: 0, b: 4, order: 1 }, ...(beyond ? [{ a: 2, b: 5, order: 1 }] : [])], none(beyond ? 6 : 5)).map((p) => [p.electrons, [...p.atoms].sort()]);
    expect(line("C", true)).toEqual([[2, [0, 1]], [2, [1, 2]]]);
    expect(line("O", false)).toEqual([[4, [0, 1, 2]]]);
    // (a sulfinylamine's sulfur gives two, its nitrogen and its oxygen one each)
    const [sulfinyl] = conjugated([at("N", 0, 0), at("S", 1.5, 0), at("O", 2.2, 1.3), at("C", -0.7, 1.2)], [{ a: 0, b: 1, order: 2 }, { a: 1, b: 2, order: 2 }, { a: 0, b: 3, order: 1 }], none(4));
    expect(sulfinyl.electrons).toBe(4);
  });

  it("are not another number's for being all a little longer or shorter together", () => {
    const told = (by: number) => { const m = annulene(none(8).map((_, k) => (k % 2 ? 1.47 : 1.34) + by)); return electronsNear(m.atoms, m.bonds, none(16)).length; };
    expect([-0.02, 0, 0.02].map(told)).toEqual([0, 0, 0]);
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
