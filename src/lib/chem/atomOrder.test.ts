import { describe, expect, it } from "vitest";
import { orderedAs, inOneOrder, type Placed } from "./atomOrder";
import { built, chiral, fluorobenzene, listed, meso, ringFlipped, shuffled } from "./atomOrder.fixtures";

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
/** The order found for `other` as `first`: the test fails, saying why, where there is none. */
function orderOf(first: Placed, other: Placed): number[] {
  const r = orderedAs(first)(other);
  if ("why" in r) throw new Error(r.why);
  return r.order;
}
/** Which of the atoms the molecule was built with each of the first's is found to be, the other listed in `order`: 0, 1, 2... where each is itself. */
const found = (first: Placed, second: Parameters<typeof listed>[0], order: readonly number[]) => orderOf(first, listed(second, order)).map((j) => order[j]);
const own = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Which way round each atom's four neighbours stand, taken in the order of their numbers: by a determinant of its own, not the module's. */
function hands(m: Placed): string {
  const near = m.atoms.map((_, i) => m.bonds.flatMap((b) => (b.a1 === i ? [b.a2] : b.a2 === i ? [b.a1] : [])).sort((a, b) => a - b));
  return near
    .flatMap((ns, i) => {
      if (ns.length !== 4) return [];
      const [o, a, b, c] = ns.map((n) => m.atoms[n]);
      const [u, v, w] = [a, b, c].map((p) => [p.x - o.x, p.y - o.y, p.z - o.z]);
      const d = u[0] * (v[1] * w[2] - v[2] * w[1]) - u[1] * (v[0] * w[2] - v[2] * w[0]) + u[2] * (v[0] * w[1] - v[1] * w[0]);
      return [`${i}${d > 0 ? "+" : "-"}`];
    })
    .join(" ");
}
/** `other`'s places on `first`'s atoms, by the order found. */
const frame = (first: Placed, other: Placed): Placed => ({ atoms: orderOf(first, other).map((j) => other.atoms[j]), bonds: first.bonds });

describe("one compound's atoms, listed in another order", () => {
  it("a chain turned, a CF3 turned: every atom its own, a CH2's two hydrogens and each fluorine with them", () => {
    const first = chiral(60, 60);
    for (const seed of SEEDS) expect(found(first, chiral(180, 75), shuffled(11, seed))).toEqual(own(11));
    for (const seed of SEEDS) expect(found(first, chiral(-60, 40), shuffled(11, seed))).toEqual(own(11));
  });

  it("a chiral molecule keeps its hand, and every CH2 and CF3 its way round, in every frame", () => {
    const first = chiral(60, 60);
    const all = SEEDS.flatMap((seed) => [180, -60, 25].map((chain) => frame(first, listed(chiral(chain, 60 + 40 * seed), shuffled(11, seed)))));
    expect(all).toHaveLength(24);
    for (const f of all) {
      expect(f.atoms.map((a) => a.el)).toEqual(first.atoms.map((a) => a.el));
      expect(hands(f)).toBe(hands(first));
    }
  });

  it("a meso compound: the centre of one hand onto the one of that hand, never onto its mirror image", () => {
    const first = meso(180, 60);
    // (C2's neighbours by number: methyl, C3, Cl, H; C3's: C2, methyl, Cl, H - the first two the other way about, so one sign here is two hands)
    expect(hands(first)).toMatch(/1(.) 2\1/);
    for (const seed of SEEDS) {
      const order = shuffled(14, seed);
      expect(found(first, meso(70, 50), order).slice(0, 8)).toEqual(own(8));
      expect(hands(frame(first, listed(meso(70, 50), order)))).toBe(hands(first));
    }
  });

  it("a ring flipped: each substituent on the face it was on", () => {
    const first = ringFlipped(false);
    for (const seed of SEEDS) expect(found(first, ringFlipped(true), shuffled(18, seed))).toEqual(own(18));
  });

  it("an aromatic ring in either Kekule structure", () => {
    for (const seed of SEEDS) {
      const order = found(fluorobenzene(false), fluorobenzene(true), shuffled(12, seed));
      // (turned over about its C-F bond, a flat ring is the same: each carbon, and its hydrogen with it)
      expect([own(6), [0, 5, 4, 3, 2, 1]]).toContainEqual(order.slice(0, 6));
      expect(order.slice(6)).toEqual(order.slice(0, 6).map((c) => c + 6));
    }
  });

  it("the ends of a double bond, and of an allene: each hydrogen on its side", () => {
    const fluoroethene = built([["C"], ["C", 0, 2], ["F", 0, 1, 1, 120], ["H", 0, 1, 1, 120, 2, 180], ["H", 1, 1, 0, 120, 2, 0], ["H", 1, 1, 0, 120, 2, 180]]);
    for (const seed of SEEDS) expect(found(fluoroethene, fluoroethene, shuffled(6, seed))).toEqual(own(6));
    const allene = (turn: number) => {
      const m = built([["C"], ["C", 0, 2], ["F", 0, 1, 1, 120], ["H", 0, 1, 1, 120, 2, 180]]);
      const y = (deg: number) => ({ y: 0.9 * Math.cos((deg * Math.PI) / 180), z: 0.9 * Math.sin((deg * Math.PI) / 180) });
      return {
        atoms: [...m.atoms, { el: "C", x: 2.8, y: 0, z: 0 }, { el: "H", x: 3.3, ...y(90 + turn) }, { el: "H", x: 3.3, ...y(270 + turn) }],
        bonds: [...m.bonds, { a1: 1, a2: 4, order: 2 }, { a1: 4, a2: 5, order: 1 }, { a1: 4, a2: 6, order: 1 }],
      };
    };
    for (const seed of SEEDS) expect(found(allene(0), allene(12), shuffled(7, seed))).toEqual(own(7));
  });

  it("a sulfoxide's two methyls, drawn S=O and S(+)-O(-); an amine's nitrogen turned over is no hindrance", () => {
    const sulfoxide = (ends: number, charged: boolean) => {
      const m = built([["S"], ["O", 0, charged ? 1 : 2], ["C", 0, 1, 1, 106], ["C", 0, 1, 1, 106, 2, 110], ...[2, 3].flatMap((c) => [0, 120, 240].map((t): [string, number, number, number, number, number, number] => ["H", c, 1, 0, 109.5, 1, ends + t]))]);
      if (charged) {
        m.atoms[0].charge = 1;
        m.atoms[1].charge = -1;
      }
      return m;
    };
    for (const seed of SEEDS) expect(found(sulfoxide(60, false), sulfoxide(75, true), shuffled(10, seed))).toEqual(own(10));
    const amine = (up: number) => built([["N"], ["C", 0], ["F", 1, 1, 0, 109.5], ["Cl", 1, 1, 0, 109.5, 2, 120], ["H", 1, 1, 0, 109.5, 2, 240], ["H", 0, 1, 1, 109.5, 2, 180], ["Br", 0, 1, 1, 109.5, 5, up]]);
    for (const seed of SEEDS) expect(found(amine(120), amine(-120), shuffled(7, seed))).toEqual(own(7));
  });

  it("an octahedral metal's ligands: the chloride across from a fluoride is not one across from a chloride", () => {
    const metal = (r: number) => ({
      atoms: [["Rh", 0, 0, 0], ["Cl", r, 0, 0], ["Cl", -r, 0, 0], ["Cl", 0, r, 0], ["F", 0, -2, 0], ["F", 0, 0, 2], ["F", 0, 0, -2]].map(([el, x, y, z]) => ({ el: el as string, x: x as number, y: y as number, z: z as number })),
      bonds: own(6).map((i) => ({ a1: 0, a2: i + 1, order: i % 2 ? 9 : 1 })),
    });
    for (const seed of SEEDS) {
      const order = found(metal(2.3), { ...metal(2.4), bonds: metal(2.4).bonds.map((b) => ({ ...b, order: 1 })) }, shuffled(7, seed));
      expect([order[0], order[3], order[4]]).toEqual([0, 3, 4]);
    }
  });

  it("listed alike by its bonds, but its CH2's hydrogens the other way round, or a meso compound from its other end: put as the first's", () => {
    const first = chiral(60, 60);
    const swapped = listed(chiral(180, 60), [0, 1, 2, 3, 4, 5, 7, 6, 8, 9, 10]);
    expect(inOneOrder(first, swapped)).toBe(true);
    expect(orderOf(first, swapped)).toEqual([0, 1, 2, 3, 4, 5, 7, 6, 8, 9, 10]);
    const fromTheOtherEnd = listed(meso(180, 60), [3, 2, 1, 0, 6, 7, 4, 5, 11, 12, 13, 8, 9, 10]);
    expect(inOneOrder(meso(180, 60), fromTheOtherEnd)).toBe(true);
    expect(orderOf(meso(180, 60), fromTheOtherEnd).slice(0, 8)).toEqual([3, 2, 1, 0, 6, 7, 4, 5]);
    // (and one that stands alike is left as it came)
    expect(orderOf(first, chiral(180, 60))).toEqual(own(11));
  });

  /** Ligands round a centre, each its element and its place, bonded to it alone. */
  const round = (centre: string, ligands: readonly [string, number, number, number][]): Placed => ({
    atoms: [{ el: centre, x: 0, y: 0, z: 0 }, ...ligands.map(([el, x, y, z]) => ({ el, x, y, z }))],
    bonds: ligands.map((_, i) => ({ a1: 0, a2: i + 1, order: 1 })),
  });

  it("a T-shaped halogen: the fluorine at the foot of the T is never one of the two across from each other", () => {
    const t = (wide: number) => round("Cl", [["F", 1.6, 0, 0], ["F", -0.1, wide, 0], ["F", -0.1, -wide, 0]]);
    for (const seed of SEEDS) expect(found(t(1.7), t(1.75), shuffled(4, seed)).slice(0, 2)).toEqual([0, 1]);
  });

  it("five round a centre: listed alike, one before and one after they changed places stay as listed; listed otherwise, the two across stay across", () => {
    const [h, c] = [Math.sqrt(3) / 2, 0.5];
    const before = round("P", [["F", 0, 0, 1.58], ["F", 0, 0, -1.58], ["F", 1.53, 0, 0], ["F", -1.53 * c, 1.53 * h, 0], ["F", -1.53 * c, -1.53 * h, 0]]);
    // (the two that were across are now two of the three, one of the three the pivot)
    const after = round("P", [["F", 0, 1.53 * h, 1.53 * c], ["F", 0, -1.53 * h, 1.53 * c], ["F", 0, 0, -1.53], ["F", 1.58, 0, 0], ["F", -1.58, 0, 0]]);
    expect(orderOf(before, after)).toEqual(own(6));
    for (let seed = 1; seed <= 100; seed++) expect(found(before, before, shuffled(6, seed)).slice(1, 3).sort()).toEqual([1, 2]);
    // (five unlike: each is itself, whichever two are across from each other in the other record)
    const unlike = (m: Placed): Placed => ({ ...m, atoms: m.atoms.map((x, i) => ({ ...x, el: ["P", "F", "Cl", "Br", "O", "C"][i] })) });
    for (const seed of SEEDS) expect(found(unlike(before), unlike(after), shuffled(6, seed))).toEqual(own(6));
  });

  it("what identity counts as no configuration refuses nothing: an amidine's N-H on either side, an ammonium N of either hand", () => {
    const amidine = (side: number) => built([["C"], ["N", 0, 2], ["F", 0, 1, 1, 120], ["N", 0, 1, 1, 120, 2, 180], ["H", 1, 1, 0, 115, 2, side], ["H", 3, 1, 0, 120, 1, 0], ["H", 3, 1, 0, 120, 1, 180]]);
    for (const seed of SEEDS) expect(found(amidine(0), amidine(180), shuffled(7, seed)).slice(0, 5)).toEqual(own(5));
    const ammonium = (hand: number): Placed => {
      const m = built([["N"], ["C", 0], ["Cl", 0, 1, 1, 109.5], ["F", 0, 1, 1, 109.5, 2, 120 * hand], ["H", 0, 1, 1, 109.5, 2, -120 * hand], ["F", 1, 1, 0, 109.5, 2, 180], ["Cl", 1, 1, 0, 109.5, 2, 60], ["Br", 1, 1, 0, 109.5, 2, -60]]);
      return { ...m, atoms: m.atoms.map((a, i) => (i ? a : { ...a, charge: 1 })) };
    };
    for (const seed of SEEDS) expect(found(ammonium(1), ammonium(-1), shuffled(8, seed))).toEqual(own(8));
  });

  it("two ends alike by their bonds, one hydroxyl turned otherwise than the other: the same geometry comes back atom for atom", () => {
    const glycol = built([["C"], ["C", 0], ["O", 0, 1, 1, 109.5], ["O", 1, 1, 0, 109.5, 2, 60], ["H", 2, 1, 0, 109, 1, 180], ["H", 3, 1, 1, 109, 0, 60], ["H", 0, 1, 1, 109.5, 3, 180], ["H", 0, 1, 1, 109.5, 3, -60], ["H", 1, 1, 0, 109.5, 2, 180], ["H", 1, 1, 0, 109.5, 2, -60]]);
    for (const seed of SEEDS) expect(found(glycol, glycol, shuffled(10, seed))).toEqual(own(10));
  });

  it("an atom-map number says which of a methyl's hydrogens is which", () => {
    const ethane = (turn: number) => built([["C"], ["C", 0], ["H", 0, 1, 1, 109.5], ["F", 1, 1, 0, 109.5, 2, turn], ["Cl", 1, 1, 0, 109.5, 2, turn + 120], ["Br", 1, 1, 0, 109.5, 2, turn + 240], ["H", 0, 1, 1, 109.5, 2, 120], ["H", 0, 1, 1, 109.5, 2, 240]]);
    const mapped = (turn: number) => {
      const m = ethane(turn);
      return { ...m, atoms: m.atoms.map((a, i) => ({ ...a, map: i + 1 })) };
    };
    // (turned by 100 degrees: the nearest hydrogen is another one, the numbers say it is the same)
    for (const seed of SEEDS) expect(found(mapped(60), mapped(160), shuffled(8, seed))).toEqual(own(8));
    expect(found(ethane(60), ethane(160), shuffled(8, 1))).not.toEqual(own(8));
  });

  it("several pieces - an ion pair, a hydrate - each atom in its own piece", () => {
    const water = (x: number) => [{ el: "O", x, y: 0, z: 0 }, { el: "H", x: x + 0.6, y: 0.7, z: 0 }, { el: "H", x: x - 0.6, y: 0.7, z: 0 }];
    const m = { atoms: [{ el: "Na", x: 9, y: 0, z: 0, charge: 1 }, ...water(0), ...water(4)], bonds: [[1, 2], [1, 3], [4, 5], [4, 6]].map(([a1, a2]) => ({ a1, a2, order: 1 })) };
    for (const seed of SEEDS) {
      const order = found(m, m, shuffled(7, seed));
      expect(order[0]).toBe(0);
      for (const o of [1, 4]) expect(order.slice(o, o + 3).map((a) => Math.floor((a - 1) / 3))).toEqual([0, 0, 0].map(() => Math.floor((order[o] - 1) / 3)));
      expect(order[1] % 3).toBe(1);
    }
  });
});

describe("where no order is certain, none is given", () => {
  it("a molecule's mirror image, listed in another order: no way keeps its hand", () => {
    const m = chiral(60, 60);
    const mirrored = { ...m, atoms: m.atoms.map((a) => ({ ...a, z: -a.z })) };
    for (const seed of SEEDS) expect(orderedAs(m)(listed(mirrored, shuffled(11, seed)))).toEqual({ why: "no way to match its atoms with the first's keeps every centre and double bond as the first has them" });
    // (listed in the first's own order it is no question of which atom is which: left as it came, and said)
    expect(orderedAs(m)(mirrored)).toEqual({ order: own(11), unlike: true });
  });

  it("atoms bonded otherwise, or not as many", () => {
    const propanol = built([["C"], ["C", 0], ["C", 1, 1, 0], ["O", 2, 1, 1, 109.5, 0, 180]]);
    const isopropanol = built([["C"], ["C", 0], ["C", 1, 1, 0], ["O", 1, 1, 0, 109.5, 2, 120]]);
    expect(orderedAs(propanol)(isopropanol)).toEqual({ why: "its atoms are not bonded as the first's are" });
    expect(orderedAs(propanol)(built([["C"], ["C", 0]]))).toEqual({ why: "it has 2 atoms and the first 4" });
  });
});

describe("a large molecule with much of it alike", () => {
  /** A chain of `n` carbons, a CF3 on each but its two methyls, each centre's hand as `hand` gives it; every CF3 turned by `turn`. */
  const chain = (n: number, hand: (i: number) => 1 | -1, turn: number) => {
    const lines: Parameters<typeof built>[0][number][] = [["C"], ["C", 0], ["C", 1, 1, 0]];
    for (let i = 3; i < n; i++) lines.push(["C", i - 1, 1, i - 2, 111, i - 3, 180]);
    for (let i = 1; i < n - 1; i++) {
      const c = lines.length;
      lines.push(["C", i, 1, i + 1, 109.5, i - 1, 120 * hand(i)], ["H", i, 1, i + 1, 109.5, i - 1, -120 * hand(i)]);
      for (const t of [0, 120, 240]) lines.push(["F", c, 1, i, 109.5, i + 1, turn + t]);
    }
    for (const t of [60, 180, 300]) lines.push(["H", 0, 1, 1, 109.5, 2, t], ["H", n - 1, 1, n - 2, 109.5, n - 3, t]);
    return built(lines);
  };

  it("a chain of forty centres, alike from both ends but for the hand of one in its middle: from the right end, nothing before it tried again and again", () => {
    // (seen from its other end centre i is centre 41 - i, its two chain neighbours changed about: alike where their hands here are opposite)
    const hand = (i: number) => (i % 2 || i === 20 ? 1 : -1);
    const first = chain(42, hand, 60);
    const n = first.atoms.length;
    for (const seed of [1, 2]) {
      const order = shuffled(n, seed);
      const other = listed(chain(42, hand, 100), order);
      expect(hands(frame(first, other))).toBe(hands(first));
      expect(found(first, chain(42, hand, 100), order).slice(0, 42)).toEqual(own(42));
    }
  });
});
