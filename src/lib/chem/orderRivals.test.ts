import { describe, expect, it } from "vitest";
import { rivalled } from "./orderRivals";

// A reading held to the compounds near it (docs/WORKSPACE.md, *A drawing of a molecule in 3D*): known answers by hand, in one plane or on a tetrahedron's corners.

type Laid = [el: string, on: number, length: number, way: number];
/** Atoms in one plane, each by the atom it is bonded to, its bond's length and which way it goes, in degrees. */
const laid = (list: Laid[]) => {
  const at: [number, number][] = [];
  list.forEach(([, on, length, way], i) => at.push(i ? [at[on][0] + length * Math.cos((way * Math.PI) / 180), at[on][1] + length * Math.sin((way * Math.PI) / 180)] : [0, 0]));
  return { atoms: list.map(([el], i) => ({ el, x: at[i][0], y: at[i][1], z: 0 })), pairs: list.slice(1).map(([, on], i) => [on, i + 1]) };
};
/** `rivalled` of a structure read with `orders`, its orders, charges and doubtful atoms: each carbon's hydrogens, not among its atoms, by its valence. */
const held = ({ atoms, pairs }: { atoms: { el: string; x: number; y: number; z: number }[]; pairs: number[][] }, orders: number[]) => {
  const sum = atoms.map((_, i) => pairs.reduce((s, p, k) => s + (p.includes(i) ? orders[k] : 0), 0));
  const r = rivalled(atoms, pairs.map(([a, b], k) => ({ a, b, order: orders[k] })), atoms.map(() => 0), atoms.map((a, i) => (a.el === "C" ? 4 - sum[i] : 0)), atoms.map((a) => a.el === "C"));
  return [r.orders.join(""), r.charges.map((c) => (c < 0 ? "-" : c > 0 ? "+" : "0")).join(""), r.doubtful.join(" ")];
};

/** Four carbons in a row, trans: the three bonds' lengths and the angle at each inner one. */
const four = (lengths: [number, number, number], angle: number) => laid([["C", 0, 0, 0], ["C", 0, lengths[0], 0], ["C", 1, lengths[1], 180 - angle], ["C", 2, lengths[2], 0]]);

describe("a reading and the compounds near it", () => {
  it("is the one its lengths and angles fit, whichever was read", () => {
    for (const read of [[1, 1, 1], [1, 2, 1], [2, 1, 1]]) {
      expect(held(four([1.53, 1.53, 1.53], 112), read), `butane, read ${read}`).toEqual(["111", "0000", ""]);
      expect(held(four([1.5, 1.33, 1.5], 126), read), `2-butene, read ${read}`).toEqual(["121", "0000", ""]);
    }
    expect(held(four([1.34, 1.46, 1.34], 124), [1, 2, 1])).toEqual(["212", "0000", ""]);
  });

  it("is not turned by one angle out of place, where its lengths are clear", () => {
    expect(held(four([1.5, 1.33, 1.5], 98), [1, 2, 1]).slice(0, 2)).toEqual(["121", "0000"]);
  });

  it("is a ring's cation or its dihydro compound by the ring's lengths, and told between the two: 1-methylpyridinium, 1-methyl-1,4-dihydropyridine", () => {
    /** The ring by its sides from the N round to the carbon across, the angle at the N 120 degrees. */
    const ring = (n: number, beside: number, far: number) => {
      const x = n * Math.sin(Math.PI / 3);
      const y = -n / 2 - beside;
      const at = [[0, 0], [x, -n / 2], [x, y], [0, y - Math.sqrt(far * far - x * x)], [-x, y], [-x, -n / 2], [0, 1.47]];
      return { atoms: at.map(([px, py], k) => ({ el: k ? "C" : "N", x: px, y: py, z: 0 })), pairs: [...[0, 1, 2, 3, 4, 5].map((k) => [k, (k + 1) % 6]), [0, 6]] };
    };
    const read = [1, 2, 1, 1, 2, 1, 1];
    expect(held(ring(1.35, 1.35, 1.39), read).slice(1)).toEqual(["+000000", ""]);
    expect(held(ring(1.38, 1.38, 1.5), read)).toEqual(["1211211", "0000000", ""]);
    expect(held(ring(1.365, 1.365, 1.445), read)[2]).toBe("0 1 2 3 4 5");
  });

  it("tells the atoms of one that fits about as well", () => {
    expect(held(four([1.55, 1.43, 1.55], 117), [1, 2, 1])[2]).toBe("1 2");
    expect(held(four([1.55, 1.43, 1.55], 117), [1, 1, 1])[2]).toBe("1 2");
  });

  it("says how far off the nearest of them is, whether it is told or not", () => {
    const margin = (middle: number) => {
      const { atoms, pairs } = four([1.53, middle, 1.53], 112);
      return rivalled(atoms, pairs.map(([p, q]) => ({ a: p, b: q, order: 1 })), [0, 0, 0, 0], [3, 2, 2, 3], [true, true, true, true]).margin;
    };
    expect(margin(1.53)).toBeGreaterThan(margin(1.46));
    expect(margin(1.46)).toBeGreaterThan(margin(1.42));
    // (methane: none at all)
    expect(rivalled([{ el: "C", x: 0, y: 0, z: 0 }], [], [0], [4], [true]).margin).toBe(Infinity);
  });

  it("does not take a double bond as long as a single one, however flat its carbons lie: it tells them", () => {
    // (ethane-1,1,2,2-tetrol, all in one plane)
    const flat = laid([["C", 0, 0, 0], ["C", 0, 1.5, 0], ["O", 0, 1.5, 120], ["O", 0, 1.5, 240], ["O", 1, 1.5, 60], ["O", 1, 1.5, 300], ["H", 2, 1, 180], ["H", 3, 1, 180], ["H", 4, 1, 0], ["H", 5, 1, 0]]);
    const [orders, , doubtful] = held(flat, [1, 1, 1, 1, 1, 1, 1, 1, 1]);
    expect([orders, doubtful]).toEqual(["111111111", "0 1"]);
  });

  it("has no enolate of an acid or a ketone, whose proton no crystal is without: only one another C=O holds", () => {
    // (acetic acid's carbons, the bond between them short: no ketene's hydrate read)
    const acid = laid([["C", 0, 0, 0], ["C", 0, 1.46, 0], ["O", 1, 1.23, 60], ["O", 1, 1.32, 300], ["H", 3, 1, 0]]);
    expect(held(acid, [1, 2, 1, 1]).slice(0, 2)).toEqual(["1211", "00000"]);
    // (a 1,3-diketone's anion: C-C and C-O all between single and double)
    const diketonate = laid([["C", 0, 0, 0], ["C", 0, 1.4, 0], ["C", 0, 1.4, 124], ["O", 1, 1.27, 60], ["O", 2, 1.27, 64], ["C", 1, 1.51, 300], ["C", 2, 1.51, 184]]);
    const [orders, charges] = held(diketonate, [1, 1, 2, 2, 1, 1]);
    expect([[...charges].filter((c) => c === "-").length, [...orders].filter((o) => o === "2").length]).toEqual([1, 2]);
  });

  it("counts an N's charge from its hydrogens, and an aromatic ring for one: imidazole and its cation", () => {
    // (a ring of five, every side 1.36 long, its first atom an N, with an H; the third one too, or not)
    const ring = (second: boolean) => {
      const at = (k: number, far: number) => ({ x: far * Math.cos((2 * Math.PI * k) / 5), y: far * Math.sin((2 * Math.PI * k) / 5), z: 0 });
      const h = second ? [0, 2] : [0];
      return { atoms: [..."NCNCC"].map((el, k) => ({ el, ...at(k, 1.157) })).concat(h.map((k) => ({ el: "H", ...at(k, 2.16) }))), pairs: [...[0, 1, 2, 3, 4].map((k) => [k, (k + 1) % 5]), ...h.map((k, j) => [k, 5 + j])] };
    };
    expect(held(ring(false), [1, 2, 1, 2, 1, 1])).toEqual(["121211", "000000", ""]);
    expect(held(ring(true), [1, 2, 1, 2, 1, 1, 1]).slice(0, 2)).toEqual(["1212111", "00+0000"]);
  });
});
