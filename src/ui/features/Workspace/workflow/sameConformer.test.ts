import { describe, expect, it } from "vitest";
import { ALIKE_WAYS, numbered, SAME_CONFORMER, Sameness, WAY_STEPS, work } from "./sameConformer";
import { runMeno, runMenoInTurns } from "./meno";
import { rmsd } from "../../../../lib/chem/rigidFit";
import { entryOfSet, setEntries, type SetEntry } from "./entries";

/** A geometry turned about z by `deg` and moved by `by`. */
const turned = (xyz: readonly number[], deg: number, by = [0, 0, 0]) => {
  const t = (deg * Math.PI) / 180;
  const out: number[] = [];
  for (let i = 0; i < xyz.length; i += 3) out.push(Math.cos(t) * xyz[i] - Math.sin(t) * xyz[i + 1] + by[0], Math.sin(t) * xyz[i] + Math.cos(t) * xyz[i + 1] + by[1], xyz[i + 2] + by[2]);
  return out;
};
/** A geometry with its atoms renumbered: atom k of the result is atom `order[k]` of `xyz`. */
const renumbered = (xyz: readonly number[], order: readonly number[]) => order.flatMap((i) => [xyz[3 * i], xyz[3 * i + 1], xyz[3 * i + 2]]);

/** Hydrogen peroxide, H-O-O-H at a dihedral of `deg`: O, O, H on the first, H on the second. */
function peroxide(deg: number): number[] {
  const t = (deg * Math.PI) / 180;
  const h = 0.97 * Math.sin((100 * Math.PI) / 180);
  const along = -0.97 * Math.cos((100 * Math.PI) / 180);
  return [0, 0, 0, 1.47, 0, 0, -along, h, 0, 1.47 + along, h * Math.cos(t), h * Math.sin(t)];
}
const PEROXIDE = { atoms: [{ el: "O" }, { el: "O" }, { el: "H" }, { el: "H" }], bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }, { a1: 1, a2: 3, order: 1 }] };

/** Ethane, staggered: C, C, then three H on each. */
function ethane(): number[] {
  const out = [0, 0, 0, 0, 0, 1.53];
  for (const [z, from] of [[-0.36, 0], [1.89, 60]] as const)
    for (let k = 0; k < 3; k++) {
      const a = ((from + 120 * k) * Math.PI) / 180;
      out.push(1.03 * Math.cos(a), 1.03 * Math.sin(a), z);
    }
  return out;
}
const ETHANE = {
  atoms: [{ el: "C" }, { el: "C" }, ...Array.from({ length: 6 }, () => ({ el: "H" }))],
  bonds: [{ a1: 0, a2: 1, order: 1 }, ...[2, 3, 4].map((h) => ({ a1: 0, a2: h, order: 1 })), ...[5, 6, 7].map((h) => ({ a1: 1, a2: h, order: 1 }))],
};

describe("the same conformer", () => {
  it("is one geometry turned and moved, its alike atoms swapped - all atoms within 0.01 Å", () => {
    const s = new Sameness(ETHANE.atoms, ETHANE.bonds, ethane());
    const a = ethane();
    // (turned, moved, its carbons swapped, and the hydrogens on each taken in another order)
    const b = turned(renumbered(a, [1, 0, 6, 7, 5, 3, 2, 4]), 37, [2, -1, 5]);
    const laid = s.apart(a, b)!;
    expect(laid.rmsd).toBeLessThan(1e-6);
    // (staggered ethane's carbons swap onto each other by a turn too: either way, the hydrogens follow)
    expect(new Set(laid.to)).toEqual(new Set([0, 1, 2, 3, 4, 5, 6, 7]));
    expect(s.same(a, b)).toBe(true);
    // (a hair beyond the definition: two)
    const moved = [...b];
    moved[3 * 7] += 0.04;
    expect(s.same(a, moved)).toBe(false);
  });

  it("keeps a conformer and its mirror image apart - and says where each atom goes in the mirror image", () => {
    const s = new Sameness(PEROXIDE.atoms, PEROXIDE.bonds, peroxide(115));
    const a = peroxide(115);
    const mirror = turned(peroxide(-115), 80, [1, 1, 1]);
    expect(s.same(a, mirror)).toBe(false);
    const m = s.mirrorOf(a, mirror)!;
    expect(m.rmsd).toBeLessThan(1e-6);
    expect(m.to).toHaveLength(4);
    // (the other gauche form is no mirror image of this one's: 60° apart)
    expect(s.mirrorOf(a, peroxide(-55))).toBeNull();
    // (and a geometry the same as itself, renumbered: the same)
    expect(s.same(a, renumbered(a, [1, 0, 3, 2]))).toBe(true);
    expect(SAME_CONFORMER).toBe(0.01);
  });

  it("takes a phenyl turned half about its bond for the same conformer, whichever ring bonds its Kekulé structure makes double", () => {
    const a = toluene();
    // (the ring and its hydrogens turned 180° about the x axis, its bond to the methyl; the methyl as it was)
    const ring = new Set([0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11]);
    const b = a.map((v, k) => (ring.has(Math.floor(k / 3)) && k % 3 !== 0 ? -v : v));
    // (its ortho and meta carbons now each where the other was: C1=C2 lies where C1-C6 was)
    expect(Math.hypot(b[3] - a[15], b[4] - a[16], b[5] - a[17])).toBeLessThan(1e-9);
    const s = new Sameness(TOLUENE.atoms, TOLUENE.bonds, a);
    expect(s.apart(a, turned(b, 50, [1, 2, 3]))!.rmsd).toBeLessThan(1e-6);
    // (and the other Kekulé structure the same)
    expect(new Sameness(TOLUENE.atoms, TOLUENE_OTHER_KEKULE, a).same(a, b)).toBe(true);
  });

  it("keeps a cyclooctatetraene's double bonds where they are: its bonds shifted round by one are another geometry", () => {
    const a = cyclooctatetraene();
    // (each atom where the next was: the same places, its double bonds now where its single bonds were - 4n atoms, no Hückel ring)
    const shifted = renumbered(a, [1, 2, 3, 4, 5, 6, 7, 0, 9, 10, 11, 12, 13, 14, 15, 8]);
    const s = new Sameness(COT.atoms, COT.bonds, a);
    expect(s.same(a, shifted)).toBe(false);
    expect(s.same(a, turned(renumbered(a, [2, 3, 4, 5, 6, 7, 0, 1, 10, 11, 12, 13, 14, 15, 8, 9]), 20))).toBe(true);
  });

  it("takes a pyrrole turned half about its nitrogen's bond for the same conformer: its one Kekulé structure maps onto itself", () => {
    // (six pi electrons in five atoms: the nitrogen has no double bond, so the ring is no Hückel ring by its atoms - and
    //  needs none, as turning it over takes C2=C3 onto C5=C4)
    const a = methylpyrrole();
    const ring = new Set([0, 1, 2, 3, 4, 6, 7, 8, 9]);
    const b = a.map((v, k) => (ring.has(Math.floor(k / 3)) && k % 3 !== 0 ? -v : v));
    expect(Math.hypot(b[3] - a[12], b[4] - a[13], b[5] - a[14])).toBeLessThan(1e-9);
    expect(new Sameness(METHYLPYRROLE.atoms, METHYLPYRROLE.bonds, a).same(a, turned(b, -30))).toBe(true);
  });
});

/** 1-Methylpyrrole: N1, C2 to C5 round its ring, the methyl's C, H on C2 to C5, then the methyl's three, none in the ring's plane. */
function methylpyrrole(): number[] {
  const out: number[] = [];
  const at = (r: number, k: number) => [r * Math.cos((2 * k * Math.PI) / 5), r * Math.sin((2 * k * Math.PI) / 5), 0];
  for (let k = 0; k < 5; k++) out.push(...at(1.174, k));
  out.push(2.63, 0, 0);
  for (let k = 1; k < 5; k++) out.push(...at(2.25, k));
  for (let k = 0; k < 3; k++) {
    const t = (2 * k * Math.PI) / 3 + 0.4;
    out.push(2.99, 1.03 * Math.cos(t), 1.03 * Math.sin(t));
  }
  return out;
}
const METHYLPYRROLE = {
  atoms: [{ el: "N" }, ...Array.from({ length: 5 }, () => ({ el: "C" })), ...Array.from({ length: 7 }, () => ({ el: "H" }))],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 1, a2: 2, order: 2 },
    { a1: 2, a2: 3, order: 1 },
    { a1: 3, a2: 4, order: 2 },
    { a1: 4, a2: 0, order: 1 },
    { a1: 0, a2: 5, order: 1 },
    ...[1, 2, 3, 4].map((c, k) => ({ a1: c, a2: 6 + k, order: 1 })),
    ...[10, 11, 12].map((h) => ({ a1: 5, a2: h, order: 1 })),
  ],
};

/** Cyclooctatetraene, flat here: C1=C2 1.34 Å, C2-C3 1.47 Å and so on round, each corner 135°; then each carbon's H, outwards. */
function cyclooctatetraene(): number[] {
  const cs: number[][] = [[0, 0, 0]];
  for (let k = 0; k < 7; k++) {
    const [x, y] = cs[k];
    const t = (k * Math.PI) / 4;
    const d = k % 2 ? 1.47 : 1.34;
    cs.push([x + d * Math.cos(t), y + d * Math.sin(t), 0]);
  }
  const c = [0, 1].map((d) => cs.reduce((m, p) => m + p[d] / 8, 0));
  const hs = cs.map(([x, y]) => {
    const r = Math.hypot(x - c[0], y - c[1]);
    return [x + (1.08 * (x - c[0])) / r, y + (1.08 * (y - c[1])) / r, 0];
  });
  return [...cs, ...hs].flat();
}
const COT = {
  atoms: [...Array.from({ length: 8 }, () => ({ el: "C" })), ...Array.from({ length: 8 }, () => ({ el: "H" }))],
  bonds: [...Array.from({ length: 8 }, (_, k) => ({ a1: k, a2: (k + 1) % 8, order: k % 2 ? 1 : 2 })), ...Array.from({ length: 8 }, (_, k) => ({ a1: k, a2: 8 + k, order: 1 }))],
};

/** Toluene: the ring's carbons C1 (ipso) to C6, the methyl's C7, H on C2 to C6, then the methyl's three, none in the ring's plane. */
function toluene(): number[] {
  const out: number[] = [];
  for (let k = 0; k < 6; k++) out.push(1.39 * Math.cos((k * Math.PI) / 3), 1.39 * Math.sin((k * Math.PI) / 3), 0);
  out.push(2.9, 0, 0);
  for (let k = 1; k < 6; k++) out.push(2.47 * Math.cos((k * Math.PI) / 3), 2.47 * Math.sin((k * Math.PI) / 3), 0);
  for (let k = 0; k < 3; k++) {
    const t = (2 * k * Math.PI) / 3 + 0.4;
    out.push(3.26, 1.03 * Math.cos(t), 1.03 * Math.sin(t));
  }
  return out;
}
const TOLUENE = {
  atoms: [...Array.from({ length: 7 }, () => ({ el: "C" })), ...Array.from({ length: 8 }, () => ({ el: "H" }))],
  bonds: [
    { a1: 0, a2: 1, order: 2 },
    { a1: 1, a2: 2, order: 1 },
    { a1: 2, a2: 3, order: 2 },
    { a1: 3, a2: 4, order: 1 },
    { a1: 4, a2: 5, order: 2 },
    { a1: 5, a2: 0, order: 1 },
    { a1: 0, a2: 6, order: 1 },
    ...[1, 2, 3, 4, 5].map((c, k) => ({ a1: c, a2: 7 + k, order: 1 })),
    ...[12, 13, 14].map((h) => ({ a1: 6, a2: h, order: 1 })),
  ],
};
/** Toluene's other Kekulé structure: each of the ring's bonds the other order. */
const TOLUENE_OTHER_KEKULE = TOLUENE.bonds.map((b, k) => (k < 6 ? { ...b, order: 3 - b.order } : b));

/** Conformers of one compound, as a conformer set gives them: each geometry, its energy - and, where given, which stereoisomer it is. */
function conformers(xyzs: readonly number[][], energies: readonly number[], key?: (k: number) => string): SetEntry[] {
  const [first, ...rest] = xyzs;
  const m = {
    id: 1,
    at: { x: 0, y: 0 },
    atoms: PEROXIDE.atoms.map((a, i) => ({ ...a, x: first[3 * i], y: first[3 * i + 1], z: first[3 * i + 2] })),
    bonds: PEROXIDE.bonds,
    frames: rest.map((f) => [...f]),
    energies: [...energies],
    conformerSet: true as const,
  };
  return setEntries([m], "conformers").map((e, k) =>
    key ? { ...e, stereo: { perceived: true as const, elements: [], key: key(k), by: { plugin: "rdkit", version: "1" } } } : e,
  );
}

describe("Duplicates, on the one definition", () => {
  const gauche = peroxide(115);
  const mirror = turned(peroxide(-115), 80, [1, 1, 1]);
  const alike = turned(renumbered(gauche, [1, 0, 3, 2]), 33);

  it("sets aside the same conformer, its alike atoms swapped - and keeps a conformer's mirror image apart, by default", () => {
    const out = runMeno("duplicates", conformers([gauche, alike, mirror], [0, 1e-6, 0]), "conformers");
    expect(out.ok && out.kept.map((e) => e.number)).toEqual([1, 3]);
    expect(out.ok && out.aside.map((e) => e.number)).toEqual([2]);
    expect(out.said).toBe("2 of 3 kept");
    // (an OH turned 5° farther: another conformer)
    expect(runMeno("duplicates", conformers([gauche, peroxide(120)], [0, 0]), "conformers").said).toBe("2 of 2 kept");
  });

  it("counts a mirror image in where asked: degeneracy 2, and the atoms it swaps kept - only of one stereoisomer, known", () => {
    const set = conformers([gauche, alike, mirror], [0, 1e-6, 0], () => "achiral");
    const out = runMeno("duplicates", set, "conformers", { mirrors: "counted" });
    if (!out.ok) throw new Error(out.said);
    expect(out.said).toBe("1 of 3 kept · 1 mirror image counted in (degeneracy 2)");
    expect(out.kept.map((e) => [e.number, e.degeneracy])).toEqual([[1, 2]]);
    const swap = out.kept[0].mirror!;
    // (a permutation of its atoms: each oxygen to an oxygen, each hydrogen to a hydrogen)
    expect([...swap].sort()).toEqual([0, 1, 2, 3]);
    expect(swap.slice(0, 2).every((i) => i < 2) && swap.slice(2).every((i) => i >= 2)).toBe(true);
    // (said on the entry, as a list by atom)
    expect(entryOfSet(out.kept[0], "e1").properties.mirror).toMatchObject({ value: { list: swap, per: "atom" } });
    // (and Populations counts it twice: the gauche form and its mirror image against the trans form, all three at one energy)
    const three = runMeno("duplicates", conformers([gauche, mirror, peroxide(180)], [0, 0, 0], () => "achiral"), "conformers", { mirrors: "counted" });
    if (!three.ok) throw new Error(three.said);
    const shares = runMeno("populations", three.kept, "conformers", { temperature: 298.15 });
    expect(shares.ok && shares.shares!.map((x) => +x.toFixed(6))).toEqual([0.666667, 0.333333]);
    // (two stereoisomers - a chiral molecule's enantiomers - are never counted in, one in the other)
    const two = runMeno("duplicates", conformers([gauche, mirror], [0, 0], (k) => (k ? "S" : "R")), "conformers", { mirrors: "counted" });
    expect(two.ok && two.kept.map((e) => e.degeneracy)).toEqual([1, 1]);
    // (which stereoisomer each is not known: nothing done, saying why)
    expect(runMeno("duplicates", conformers([gauche, mirror], [0, 0]), "conformers", { mirrors: "counted" })).toEqual({
      ok: false,
      said: "Which stereoisomer entry 1 is is not known: a mirror image is counted in only where it is the same stereoisomer",
    });
  });
});

describe("Duplicates within each value of a property, its entries numbered each their own way", () => {
  // (a gauche peroxide - a chiral shape of an achiral molecule - as a made-up saddle point found twice: the second its
  //  mirror image, its atoms numbered H, O, H, O and bonded by another map, the O-O bond not drawn)
  const gauche = peroxide(115);
  const order = [3, 1, 2, 0];
  const mirror = renumbered(turned(peroxide(-115), 80, [1, 1, 1]), order);
  const entry = (atoms: { el: string }[], bonds: { a1: number; a2: number; order: number }[], xyz: readonly number[], id: number) => ({
    id,
    at: { x: 0, y: 0 },
    atoms: atoms.map((a, i) => ({ ...a, x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] })),
    bonds,
    energies: [0],
    imaginary: [[-300]],
    properties: [{ path: { value: "p", unit: "none" as const, status: "computed" as const } }],
  });
  const two = () =>
    setEntries(
      [
        entry(PEROXIDE.atoms, PEROXIDE.bonds, gauche, 1),
        entry(order.map((i) => PEROXIDE.atoms[i]), [{ a1: 0, a2: 1, order: 1 }, { a1: 2, a2: 3, order: 1 }], mirror, 2),
      ],
      "molecules",
    ).map((e) => ({ ...e, stereo: { perceived: true as const, elements: [], key: "achiral", by: { plugin: "rdkit", version: "1" } } }));

  it("keeps a mirror image apart by default, and counts it in where asked - the atoms it swaps in each one's own numbering", () => {
    const by = { within: "each value", groupBy: "path" };
    const apart = runMeno("duplicates", two(), "molecules", by);
    expect(apart.ok && apart.kept.length).toBe(2);
    const counted = runMeno("duplicates", two(), "molecules", { ...by, mirrors: "counted" });
    if (!counted.ok) throw new Error(counted.said);
    expect(counted.kept.map((e) => e.degeneracy)).toEqual([2]);
    // (the kept one's atom i plays in the mirror image, as that one is numbered, the part of its atom swap[i]: the kept
    //  one reflected lies over the mirror image put in that order)
    const swap = counted.kept[0].mirror!;
    expect(swap.map((i) => order[i] < 2 ? "O" : "H")).toEqual(["O", "O", "H", "H"]);
    const reflected = gauche.map((v, k) => (k % 3 === 0 ? -v : v));
    expect(rmsd(reflected, renumbered(mirror, swap))).toBeLessThan(1e-6);
  });
});

describe("Duplicates within each value of a property, a bond half made", () => {
  // (a made-up hydrogen moving from a carbon to an oxygen, H3C...H...OH: C, three H on it, the moving H on the C-O line
  //  `ch` from the C, the O 1.25 Å past it, its own H; seven atoms. The C...H reach is (0.75 + 0.32) x 1.2 = 1.284 Å)
  function transfer(ch: number): { atoms: { el: string }[]; xyz: number[] } {
    const xyz = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const t = (2 * Math.PI * k) / 3;
      xyz.push(1.028 * Math.cos(t), 1.028 * Math.sin(t), -0.363);
    }
    const o = ch + 1.25;
    const t = (104 * Math.PI) / 180;
    xyz.push(0, 0, ch, 0, 0, o, 0.97 * Math.sin(t), 0, o - 0.97 * Math.cos(t));
    return { atoms: ["C", "H", "H", "H", "H", "O", "H"].map((el) => ({ el })), xyz };
  }
  const path = { path: { value: "p", unit: "none" as const, status: "computed" as const } };
  /** Copies of `given`, each its atoms numbered in `orders[k]` (its atom i is the given's orders[k][i]), turned by 37k degrees and moved, bonded as each's own map has it: the moving H on the C in the first, on the O in the rest. */
  function copies(given: { atoms: { el: string }[]; xyz: number[] }[], orders: number[][]): SetEntry[] {
    const ms = given.map((g, k) => {
      const order = orders[k % orders.length];
      const xyz = turned(renumbered(g.xyz, order), 37 * k, [k, -k, 2 * k]);
      const on = order.indexOf(k === 0 ? 0 : 5);
      const bonds = order.flatMap((was, i) => (was === 4 ? [{ a1: i, a2: on, order: 1 }] : was === 0 || was === 5 ? [] : [{ a1: i, a2: order.indexOf(was === 6 ? 5 : 0), order: 1 }]));
      return { id: k + 1, at: { x: 0, y: 0 }, atoms: order.map((i, a) => ({ ...g.atoms[i], x: xyz[3 * a], y: xyz[3 * a + 1], z: xyz[3 * a + 2] })), bonds, energies: [-k * 1e-6], imaginary: [[-1200]], properties: [path] };
    });
    return setEntries(ms, "molecules");
  }
  const BY = { within: "each value", groupBy: "path" };
  const ORDERS = [
    [0, 1, 2, 3, 4, 5, 6],
    [6, 5, 4, 3, 2, 1, 0],
    [4, 0, 5, 1, 6, 2, 3],
    [2, 6, 1, 5, 0, 4, 3],
  ];

  it("keeps one: two copies whose moving H lies either side of the reach - 1.282 and 1.286 Å, far within 0.01 Å RMSD", () => {
    // (on paper: the H 0.004 Å apart along the line, all else alike - an RMSD of at most 0.004 / √7 = 0.0015 Å)
    numbered.geometries = 0;
    numbered.numberings = 0;
    const out = runMeno("duplicates", copies([transfer(1.282), transfer(1.286)], ORDERS), "molecules", BY);
    expect(out.said).toBe("1 of 2 entries kept · rest 1");
    // (the work: one pair near the reach in each, taken both ways - two numberings each)
    expect(numbered).toEqual({ geometries: 2, numberings: 4 });
  });

  it("keeps one of four copies with the moving H at exactly the reach", () => {
    const out = runMeno("duplicates", copies([1, 2, 3, 4].map(() => transfer(1.284)), ORDERS), "molecules", BY);
    expect(out.said).toBe("1 of 4 entries kept · rest 3");
  });

  it("keeps two: the saddle point and the hydrogen fully on the carbon - 0.19 Å apart, well past 0.01 Å RMSD", () => {
    // (pins what must not change: on paper the H moves 0.19 Å, an RMSD after the fit of some 0.07 Å)
    const out = runMeno("duplicates", copies([transfer(1.284), transfer(1.09)], ORDERS), "molecules", BY);
    expect(out.said).toBe("2 of 2 entries kept");
  });

  it("past the bonds half made it tries both ways, bonds each as its distances say - a duplicate missed, said, never two made one", () => {
    // (a made-up CH5 at the reach: five H round a C, a trigonal bipyramid - five pairs near the reach, past the four tried)
    const ch5 = (last: number) => {
      const r = [1.284, 1.284, 1.284, 1.284, last];
      const dirs = [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-0.5, Math.sqrt(3) / 2, 0], [-0.5, -Math.sqrt(3) / 2, 0]];
      return { atoms: ["C", "H", "H", "H", "H", "H"].map((el) => ({ el })), xyz: [0, 0, 0, ...dirs.flatMap((d, k) => d.map((v) => v * r[k]))] };
    };
    const entries = (a: number, b: number) =>
      setEntries(
        [ch5(a), ch5(b)].map((g, k) => {
          const xyz = turned(g.xyz, 50 * k);
          return { id: k + 1, at: { x: 0, y: 0 }, atoms: g.atoms.map((x, i) => ({ ...x, x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] })), bonds: [], energies: [0], imaginary: [[-900]], properties: [path] };
        }),
        "molecules",
      );
    numbered.numberings = 0;
    // (alike: one numbering each, the same - one, and said)
    expect(runMeno("duplicates", entries(1.284, 1.284), "molecules", BY).said).toBe("1 of 2 entries kept · rest 1 · 2 entries have more than 4 bonds half made: duplicates of them could be missed");
    expect(numbered.numberings).toBe(2);
    // (one H 0.008 Å either side of the reach: one by the rule, missed - two, and said)
    expect(runMeno("duplicates", entries(1.28, 1.288), "molecules", BY).said).toBe("2 of 2 entries kept · 2 entries have more than 4 bonds half made: duplicates of them could be missed");
  });

  it("works out each entry's numberings in a turn of its own, letting the page go on between", async () => {
    const all = copies([1, 2, 3, 4, 5, 6].map((k) => transfer(1.28 + 0.001 * k)), ORDERS);
    numbered.geometries = 0;
    const seen: number[] = [];
    const out = await runMenoInTurns("duplicates", all, "molecules", BY, undefined, { slice: 0, now: () => 0, pause: async () => void seen.push(numbered.geometries) });
    expect(out?.said).toBe("1 of 6 entries kept · rest 5");
    // (between two turns, at most one entry's numberings worked out)
    expect(seen.every((n, i) => n - (seen[i - 1] ?? 0) <= 1)).toBe(true);
    expect(seen.length).toBeGreaterThanOrEqual(5);
  });
});

describe("past the ways it tries", () => {
  // (a centre with 7 two-carbon arms: 7! = 5,040 ways onto itself, past the 1,000 tried - its atoms taken against
  //  their own alone)
  const ARMS = 7;
  const atoms = [{ el: "W" }, ...Array.from({ length: 2 * ARMS }, () => ({ el: "C" }))];
  const bonds = Array.from({ length: ARMS }, (_, k) => [{ a1: 0, a2: 1 + 2 * k, order: 1 }, { a1: 1 + 2 * k, a2: 2 + 2 * k, order: 1 }]).flat();
  const xyz = [0, 0, 0];
  for (let k = 0; k < ARMS; k++) {
    // (each arm its own way out, none alike)
    const t = (2 * Math.PI * k) / ARMS + 0.1 * k * k;
    const z = Math.cos(1 + k);
    const r = Math.sqrt(1 - z * z);
    const d = [r * Math.cos(t), r * Math.sin(t), z];
    xyz.push(...d.map((v) => 2.1 * v), ...d.map((v) => 3.6 * v + 0.3 * (k % 2)));
  }
  // (the same conformer, two arms' labels swapped)
  const swapped = renumbered(xyz, [0, 3, 4, 1, 2, ...Array.from({ length: 2 * ARMS - 4 }, (_, i) => 5 + i)]);

  it("misses a duplicate it cannot try every way - and says so on the step's line", () => {
    const same = new Sameness(atoms, bonds, xyz);
    expect(same.capped).toBe(true);
    expect(same.same(xyz, swapped)).toBe(false);
    const m = { id: 1, at: { x: 0, y: 0 }, atoms: atoms.map((a, i) => ({ ...a, x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] })), bonds, frames: [swapped], energies: [0, 0], conformerSet: true as const };
    const out = runMeno("duplicates", setEntries([m], "conformers"), "conformers");
    expect(out.said).toBe("2 of 2 kept · 1 compound has more than 1,000 symmetric ways: duplicates of it could be missed");
    // (one of it alone: nothing to miss, nothing said of the ways - only that it is one)
    expect(runMeno("duplicates", setEntries([{ ...m, frames: [], energies: [0] }], "conformers"), "conformers").said).toBe("1 of 1 kept · the compound has one conformer");
  });
});

/** M(PPh3)k with its hydrogens: the metal, any other ligands, then each phosphine's P and its three phenyls, each ring's carbons then their hydrogens. */
function phosphines(metal: string, k: number, others: string[] = []) {
  const atoms: { el: string }[] = [{ el: metal }];
  const bonds: { a1: number; a2: number; order: number }[] = [];
  for (const el of others) bonds.push({ a1: 0, a2: atoms.push({ el }) - 1, order: 1 });
  for (let p = 0; p < k; p++) {
    const P = atoms.push({ el: "P" }) - 1;
    bonds.push({ a1: 0, a2: P, order: 1 });
    for (let r = 0; r < 3; r++) {
      const c = Array.from({ length: 6 }, () => atoms.push({ el: "C" }) - 1);
      c.forEach((x, i) => bonds.push({ a1: x, a2: c[(i + 1) % 6], order: i % 2 ? 1 : 2 }));
      bonds.push({ a1: P, a2: c[0], order: 1 });
      for (const x of c.slice(1)) bonds.push({ a1: x, a2: atoms.push({ el: "H" }) - 1, order: 1 });
    }
  }
  return { atoms, bonds };
}

describe("the search for the ways", () => {
  it("stops past the ways it tries: Pd(PPh3)4, its ways millions, in under 100,000 steps for both its searches", () => {
    // (its four phosphines and twelve phenyls map onto each other every way round: 4! (3! 2^3)^4 ways and more)
    const { atoms, bonds } = phosphines("Pd", 4);
    work.steps = 0;
    expect(new Sameness(atoms, bonds).capped).toBe(true);
    expect(work.steps).toBeGreaterThan(ALIKE_WAYS);
    // (80,130 steps, measured 2026-11-01: a change to the symmetry classes or the search that takes it past this is to be looked at)
    expect(work.steps).toBeLessThan(100_000);
    expect(work.steps).toBeLessThan(2 * WAY_STEPS);
    // (and RhCl(PPh3)3 so too)
    const rh = phosphines("Rh", 3, ["Cl"]);
    work.steps = 0;
    expect(new Sameness(rh.atoms, rh.bonds).capped).toBe(true);
    expect(work.steps).toBeLessThan(100_000);
  });

  it("takes an atom only to one of its isotope: a 13C among a centre's three carbons, 2 ways, not 6", () => {
    // (a carbon bearing an N, two carbons and a 13C: only the two 12C swap)
    const atoms = [{ el: "C" }, { el: "N" }, { el: "C" }, { el: "C" }, { el: "C", isotope: 13 }];
    const bonds = [1, 2, 3, 4].map((k) => ({ a1: 0, a2: k, order: 1 }));
    const xyz = [0, 0, 0, 0, 0, 1.47, 1.45, 0, -0.5, -0.72, 1.25, -0.5, -0.72, -1.25, -0.5];
    const same = new Sameness(atoms, bonds, xyz) as unknown as { ways: unknown[]; capped: boolean };
    expect(same.capped).toBe(false);
    expect(same.ways).toHaveLength(2);
  });

  it("finds every way where they are fewer than it tries: a triphenylphosphine's, its phenyls turned over and round", () => {
    const { atoms, bonds } = phosphines("Au", 1);
    work.steps = 0;
    expect(new Sameness(atoms, bonds).capped).toBe(false);
    expect(work.steps).toBeGreaterThan(0);
    expect(work.steps).toBeLessThan(ALIKE_WAYS);
  });
});
