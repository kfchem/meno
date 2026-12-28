import { describe, expect, it } from "vitest";
import { cipIn3d, runsIn3dOf } from "./in3d";

/** Four groups round a C at the corners of a tetrahedron: CHFClBr, H, F, Cl, Br in that order of places. */
const tetrahedron = [
  [1, 1, 1],
  [1, -1, -1],
  [-1, 1, -1],
  [-1, -1, 1],
];
function chfclbr(order: string[]) {
  const atoms = [{ el: "C" }, ...order.map((el) => ({ el }))];
  const bonds = order.map((_, k) => ({ a1: 0, a2: k + 1, order: 1 }));
  const xyz = [0, 0, 0, ...tetrahedron.flatMap((p) => p.map((v) => v * 0.63))];
  return { atoms, bonds, xyz };
}

// (`m` with its hydrogens taken out: counted on the atoms they were on, or not counted)
const without = <M extends { atoms: { el: string }[]; bonds: { a1: number; a2: number; order: number }[]; xyz: number[] }>(m: M, counted = true) => {
  const heavy = m.atoms.flatMap((a, i) => (a.el === "H" ? [] : [i]));
  const at = new Map(heavy.map((i, k) => [i, k]));
  const hs = (i: number) => m.bonds.filter((b) => (b.a1 === i && !at.has(b.a2)) || (b.a2 === i && !at.has(b.a1))).length;
  return {
    atoms: heavy.map((i) => ({ ...m.atoms[i], ...(counted ? { hs: hs(i) } : {}) })),
    bonds: m.bonds.flatMap((b) => (at.has(b.a1) && at.has(b.a2) ? [{ ...b, a1: at.get(b.a1)!, a2: at.get(b.a2)! }] : [])),
    xyz: heavy.flatMap((i) => m.xyz.slice(3 * i, 3 * i + 3)),
  };
};

describe("R and S, E and Z of a molecule in 3D, read from its places", () => {
  it("reads a centre from where its four groups are - two swapped, the other one", () => {
    const one = cipIn3d(chfclbr(["H", "F", "Cl", "Br"])).atoms["0"];
    const other = cipIn3d(chfclbr(["H", "Cl", "F", "Br"])).atoms["0"];
    expect(new Set([one, other])).toEqual(new Set(["R", "S"]));
  });

  it("gives an atom of four groups two of them alike none: a CH2Cl2's C - and says nothing of it, no unit", () => {
    expect(cipIn3d(chfclbr(["H", "H", "Cl", "Cl"])).atoms).toEqual({});
    expect(cipIn3d(chfclbr(["H", "H", "Cl", "Cl"])).said).toBeUndefined();
  });

  it("gives a double bond twisted near a right angle none, and says so; turned either way from it, its E or Z", () => {
    // (1-chloro-2-fluoroethene along x: Cl on C1 in the plane z = 0, F on C2 turned about the bond by the angle given)
    const twisted = (deg: number) => {
      const t = (deg * Math.PI) / 180;
      return {
        atoms: [{ el: "Cl" }, { el: "C" }, { el: "C" }, { el: "F" }, { el: "H" }, { el: "H" }],
        bonds: [
          { a1: 0, a2: 1, order: 1 },
          { a1: 1, a2: 2, order: 2 },
          { a1: 2, a2: 3, order: 1 },
          { a1: 1, a2: 4, order: 1 },
          { a1: 2, a2: 5, order: 1 },
        ],
        xyz: [-0.7, 1.2, 0, 0, 0, 0, 1.33, 0, 0, 2.03, 1.2 * Math.cos(t), 1.2 * Math.sin(t), -0.5, -0.9, 0, 1.83, -0.9 * Math.cos(t), -0.9 * Math.sin(t)],
      };
    };
    // (to within thirty degrees: another shape of the same molecule, turned a little further, would else be given the other letter)
    for (const deg of [65, 85, 90, 95, 115]) {
      const r = cipIn3d(twisted(deg));
      expect([r.bonds, r.said], `${deg}`).toEqual([{}, { atoms: {}, bonds: { "1": "flat" } }]);
    }
    expect(cipIn3d(twisted(30)).bonds).toEqual({ "1": "Z" });
    expect(cipIn3d(twisted(150)).bonds).toEqual({ "1": "E" });
  });

  it("gives a centre whose groups lie nearly in a plane none, and says so - never a guessed sense; nothing of one nearly flat that is no unit", () => {
    // (CHFClBr pressed flat: its four groups round it in the plane z = 0)
    const flat = (order: string[]) => ({ ...chfclbr(order), xyz: [0, 0, 0, 1.1, 0, 0, 0, 1.1, 0, -1.1, 0, 0, 0, -1.1, 0.001] });
    const r = cipIn3d(flat(["H", "F", "Cl", "Br"]));
    expect([r.atoms, r.said]).toEqual([{}, { atoms: { "0": "flat" }, bonds: {} }]);
    expect(cipIn3d(flat(["H", "H", "Cl", "Cl"])).said).toBeUndefined();
    // (and where they lean a tenth of an angstrom to either side of the plane: neither letter, not one for each side)
    for (const z of [0.1, -0.1]) {
      const leaning = { ...chfclbr(["H", "F", "Cl", "Br"]), xyz: [0, 0, 0, 1.1, 0, z, 0, 1.1, -z, -1.1, 0, z, 0, -1.1, -z] };
      expect(cipIn3d(leaning), `${z}`).toEqual({ atoms: {}, bonds: {}, said: { atoms: { "0": "flat" }, bonds: {} } });
    }
    // (a CHFClBr as it is: R or S, nothing said)
    expect(cipIn3d(chfclbr(["H", "F", "Cl", "Br"])).said).toBeUndefined();
  });

  it("gives a centre whose three groups other than its hydrogen lie in its plane none, and says so, though the hydrogen is off it: where a program has put one says no more than they do", () => {
    const over = (order: string[]) => ({ ...chfclbr(order), xyz: [0, 0, 0, 0, 0, 1.1, 1.5, 0, 0, -0.75, 1.3, 0, -0.75, -1.3, 0] });
    expect(cipIn3d(over(["H", "F", "Cl", "Br"]))).toEqual({ atoms: {}, bonds: {}, said: { atoms: { "0": "flat" }, bonds: {} } });
    expect(Object.keys(cipIn3d(over(["F", "H", "Cl", "Br"])).atoms)).toEqual(["0"]);
  });

  it("two centres a small ring ties together, 1-fluorobicyclo[2.1.0]pentane's: labelled where three of each one's four threes show it; both said where neither shows one", () => {
    const ring = [[0, 0.765, 0], [1.53, 0.78, 0], [1.53, -0.78, 0], [0, -0.765, 0], [-0.507, 0, 1.197]];
    /** The F on the first carbon out along `way`, the H on the fourth along the mirror image of `other`; the whole turned over by `hand` -1. */
    const housane = (way: number[], other = way, hand = 1) => {
      const out = (c: number[], s: number, l: number, v: number[]) => c.map((x, k) => x + (l * (k === 1 ? s : 1) * v[k]) / Math.hypot(...v));
      const hs = [[2.1, 1.2, 0.8], [2.1, 1.2, -0.8], [2.1, -1.2, 0.8], [2.1, -1.2, -0.8], [-1.55, 0, 1.0], [-0.1, 0, 2.2]];
      return cipIn3d({
        atoms: [...ring.map(() => ({ el: "C" })), { el: "F" }, { el: "H" }, ...hs.map(() => ({ el: "H" }))],
        bonds: [[0, 5], [0, 1], [0, 3], [0, 4], [3, 6], [3, 2], [3, 4], [1, 2], [1, 7], [1, 8], [2, 9], [2, 10], [4, 11], [4, 12]].map(([a1, a2]) => ({ a1, a2, order: 1 })),
        xyz: [...ring, out(ring[0], 1, 1.36, way), out(ring[3], -1, 1.09, other), ...hs].flatMap(([x, y, z]) => [x, y, hand * z]),
      });
    };
    const away = [-0.365, 0.823, -0.436];
    const plain = housane(away);
    expect([Object.keys(plain.atoms), plain.said]).toEqual([["0", "3"], undefined]);
    // (each group in the plane of the ring of four: three of the four show the centre as before)
    expect(housane([-1, 1, 0])).toEqual(plain);
    // (straight on from the bond the two rings share: two of the four flat)
    expect(housane([0, 1, 0])).toEqual({ atoms: {}, bonds: {}, said: { atoms: { "0": "flat", "3": "flat" }, bonds: {} } });
    // (one of the two alone, in either mirror image: it is a centre in one of its two ways round beside the other, and is said)
    for (const hand of [1, -1]) {
      const r = housane(away, [0, 1, 0], hand);
      expect([Object.keys(r.atoms).filter((k) => k === "3"), r.said?.atoms["3"]], `${hand}`).toEqual([[], "flat"]);
    }
  });

  it("reads a carbon's R or S beside a metal bonded to it alone, as an alkyllithium's or a stannane's", () => {
    for (const el of ["Li", "Mg", "Sn"]) {
      const [r, turned] = [["H", "F", "Cl", el], ["F", "H", "Cl", el]].map((order) => cipIn3d(chfclbr(order)));
      expect([r.said, turned.said], el).toEqual([undefined, undefined]);
      expect([r.atoms["0"], turned.atoms["0"]].sort(), el).toEqual(["R", "S"]);
    }
  });

  it("takes no carbon of a ring that lies flat on a metal for a centre, whatever the metal", () => {
    // (two rings of five carbons with their hydrogens, over and under the metal; a chlorine and a bromine beside each other on one)
    const sandwich = (el: string, up: number, groups: string[]) => {
      const atoms = [{ el }], xyz = [0, 0, 0], bonds: { a1: number; a2: number; order: number }[] = [];
      for (const side of [1, -1]) for (let k = 0; k < 5; k++) {
        const [x, y] = [Math.cos((2 * Math.PI * k) / 5), Math.sin((2 * Math.PI * k) / 5)];
        const c = side > 0 ? 1 + 2 * k : 11 + 2 * k;
        const on = (side > 0 && groups[k]) || "H";
        atoms.push({ el: "C" }, { el: on });
        xyz.push(1.21 * x, 1.21 * y, side * up, (on === "H" ? 2.29 : 2.95) * x, (on === "H" ? 2.29 : 2.95) * y, side * up);
        bonds.push({ a1: 0, a2: c, order: 1 }, { a1: c, a2: c + 1, order: 1 }, { a1: c, a2: (k === 4 ? c - 8 : c + 2), order: 1 });
      }
      return { atoms, bonds, xyz };
    };
    for (const [el, up] of [["Fe", 1.65], ["Mg", 2.0], ["Ca", 2.35]] as const) for (const groups of [[], ["Cl", "Br"]]) {
      const m = sandwich(el, up, groups);
      // (nor where its hydrogens are counted on its carbons)
      expect([cipIn3d(m), cipIn3d(without(m))], `${el} ${groups}`).toEqual([{ atoms: {}, bonds: {} }, { atoms: {}, bonds: {} }]);
    }
  });

  it("reads a double bond's E or Z from its dihedral - not one in a ring of seven atoms or fewer", () => {
    // (1,2-dichloroethene in the plane z = 0: Cl0-C1=C2-Cl3, its Cl trans; then cis - each atom placed, its H too)
    const dichloroethene = (cis: boolean) => ({
      atoms: [{ el: "Cl" }, { el: "C" }, { el: "C" }, { el: "Cl" }, { el: "H" }, { el: "H" }],
      bonds: [
        { a1: 0, a2: 1, order: 1 },
        { a1: 1, a2: 2, order: 2 },
        { a1: 2, a2: 3, order: 1 },
        { a1: 1, a2: 4, order: 1 },
        { a1: 2, a2: 5, order: 1 },
      ],
      xyz: [-0.7, 1.2, 0, 0, 0, 0, 1.33, 0, 0, 2.03, cis ? 1.2 : -1.2, 0, -0.5, -0.9, 0, 1.83, cis ? -0.9 : 0.9, 0],
    });
    expect(cipIn3d(dichloroethene(false)).bonds).toEqual({ "1": "E" });
    expect(cipIn3d(dichloroethene(true)).bonds).toEqual({ "1": "Z" });
    // (a ring of four closed through the two Cl, as a cyclobutene's: none)
    const ring = dichloroethene(true);
    expect(cipIn3d({ ...ring, bonds: [...ring.bonds, { a1: 0, a2: 3, order: 1 }] }).bonds).toEqual({});
    // (its Cl made C and closed through a chain of carbons: a ring of seven, none; of eight, its Z)
    const closed = (k: number) => ({
      atoms: [{ el: "C" }, ...ring.atoms.slice(1, 3), { el: "C" }, ...ring.atoms.slice(4), ...Array.from({ length: k }, () => ({ el: "C" }))],
      bonds: [...ring.bonds, ...Array.from({ length: k + 1 }, (_, i) => ({ a1: i === 0 ? 0 : 5 + i, a2: i === k ? 3 : 6 + i, order: 1 }))],
      xyz: [...ring.xyz, ...Array.from({ length: k }, (_, i) => [i - 1, 4, 0]).flat()],
    });
    expect(cipIn3d(closed(3)).bonds).toEqual({});
    expect(cipIn3d(closed(4)).bonds).toEqual({ "1": "Z" });
  });

  it("gives a protonated amine's N none, its H coming and going: four groups round it all different", () => {
    // (N-ethyl-N-methylpropan-1-aminium's N, at the middle of its tetrahedron: methyl, ethyl's CH2, propyl's CH2, its H)
    const atoms = [{ el: "N", charge: 1 }, { el: "C" }, { el: "C" }, { el: "C" }, { el: "H" }, { el: "C" }, { el: "C" }, { el: "C" }];
    const bonds = [
      { a1: 0, a2: 1, order: 1 },
      { a1: 0, a2: 2, order: 1 },
      { a1: 0, a2: 3, order: 1 },
      { a1: 0, a2: 4, order: 1 },
      { a1: 2, a2: 5, order: 1 },
      { a1: 3, a2: 6, order: 1 },
      { a1: 6, a2: 7, order: 1 },
    ];
    const at = (p: number[], s: number) => p.map((v) => v * s);
    const xyz = [0, 0, 0, ...tetrahedron.flatMap((p) => at(p, 0.85)), ...at(tetrahedron[1], 1.7), ...at(tetrahedron[2], 1.7), ...at(tetrahedron[2], 2.55)];
    expect(cipIn3d({ atoms, bonds, xyz }).atoms).toEqual({});
    // (said why: it is a unit, four groups all different - its H comes and goes)
    expect(cipIn3d({ atoms, bonds, xyz }).said).toEqual({ atoms: { "0": "exchanges" }, bonds: {} });
    // (the same but neutral, a quaternary C in its place: a centre)
    expect(Object.keys(cipIn3d({ atoms: atoms.map((a, i) => (i === 0 ? { el: "C" } : a)), bonds, xyz }).atoms)).toEqual(["0"]);
  });
});

describe("an allene's axis and an odd cumulene's cis or trans in 3D, read from its places", () => {
  // (1-chloro-3-fluoroallene along x: F 0, C1, C2, C3, Cl 4, the ends' H 5 and 6 - its near end's groups in the plane z = 0, its far end's in y = 0)
  const allene = (far: 1 | -1) => ({
    atoms: [{ el: "F" }, { el: "C" }, { el: "C" }, { el: "C" }, { el: "Cl" }, { el: "H" }, { el: "H" }],
    bonds: [
      { a1: 0, a2: 1, order: 1 },
      { a1: 1, a2: 2, order: 2 },
      { a1: 2, a2: 3, order: 2 },
      { a1: 3, a2: 4, order: 1 },
      { a1: 1, a2: 5, order: 1 },
      { a1: 3, a2: 6, order: 1 },
    ],
    xyz: [-0.8, 1.2, 0, 0, 0, 0, 1.3, 0, 0, 2.6, 0, 0, 3.4, 0, 1.2 * far, -0.6, -0.9, 0, 3.2, 0, -0.9 * far],
  });
  // (1,4-difluorobutatriene in the plane z = 0, its far F on one side or the other)
  const butatriene = (far: 1 | -1) => ({
    atoms: [{ el: "F" }, { el: "C" }, { el: "C" }, { el: "C" }, { el: "C" }, { el: "F" }, { el: "H" }, { el: "H" }],
    bonds: [
      { a1: 0, a2: 1, order: 1 },
      { a1: 1, a2: 2, order: 2 },
      { a1: 2, a2: 3, order: 2 },
      { a1: 3, a2: 4, order: 2 },
      { a1: 4, a2: 5, order: 1 },
      { a1: 1, a2: 6, order: 1 },
      { a1: 4, a2: 7, order: 1 },
    ],
    xyz: [-0.7, 1.1, 0, 0, 0, 0, 1.3, 0, 0, 2.6, 0, 0, 3.9, 0, 0, 4.6, 1.1 * far, 0, -0.6, -0.9, 0, 4.5, -0.9 * far, 0],
  });

  it("reads an allene's Ra or Sa from the turn between its ends' groups, on the first double bond of its run - the other turn, the other", () => {
    const one = cipIn3d(allene(1)).bonds;
    const other = cipIn3d(allene(-1)).bonds;
    expect(Object.keys(one)).toEqual(["1"]);
    expect(new Set([one["1"], other["1"]])).toEqual(new Set(["Ra", "Sa"]));
  });

  it("reads no hand of an allene whose two ends' planes are one plane - 1,3-difluoroallene flat, its F's half a turn apart or together (as 2,4-difluoropenta-2,3-diene embedded flat) - and reads one turned from it by more than a sixth of a half turn", () => {
    // (along x: F 0 on C1 1, C2 2, C3 3 with F 4; the H's 5 on C1 and 6 on C3. C1's groups in the plane z = 0; C3's turned about x by `deg`)
    const flat = (deg: number) => {
      const t = (deg * Math.PI) / 180;
      const turn = (y: number) => [Math.cos(t) * y, Math.sin(t) * y];
      const [fy, fz] = turn(1.2);
      const [my, mz] = turn(-1.2);
      return {
        atoms: [{ el: "F" }, { el: "C" }, { el: "C" }, { el: "C" }, { el: "F" }, { el: "H" }, { el: "H" }],
        bonds: [
          { a1: 0, a2: 1, order: 1 },
          { a1: 1, a2: 2, order: 2 },
          { a1: 2, a2: 3, order: 2 },
          { a1: 3, a2: 4, order: 1 },
          { a1: 1, a2: 5, order: 1 },
          { a1: 3, a2: 6, order: 1 },
        ],
        xyz: [-0.8, 1.2, 0, 0, 0, 0, 1.3, 0, 0, 2.6, 0, 0, 3.4, fy, fz, -0.8, -1.2, 0, 3.4, my, mz],
      };
    };
    // (C3's F turned by half a turn - F-C...C-F at 180 - or none: one plane, no hand)
    for (const deg of [180, 0, 175, 5]) expect(cipIn3d(flat(deg)).bonds, `${deg}`).toEqual({});
    expect(runsIn3dOf(flat(180)).axes).toEqual([]);
    // (a quarter turn, the allene's own: a hand; and either side of the bound, a sixth of a half turn from flat)
    for (const deg of [90, 270, 35, 145]) expect(Object.values(cipIn3d(flat(deg)).bonds), `${deg}`).toHaveLength(1);
    for (const deg of [25, 155]) expect(cipIn3d(flat(deg)).bonds, `${deg}`).toEqual({});
    expect(cipIn3d(flat(90)).bonds["1"]).not.toBe(cipIn3d(flat(270)).bonds["1"]);
  });

  it("reads an odd cumulene's E or Z from its ends' groups on one side of it or the two, and no cumulated C=C's own", () => {
    expect(cipIn3d(butatriene(1)).bonds).toEqual({ "1": "Z" });
    expect(cipIn3d(butatriene(-1)).bonds).toEqual({ "1": "E" });
  });

  it("reads a P or an S whose double bond to O is taken as single (CIP 1966, convention b: a phosphine oxide's P, a sulfone's S) as a centre; a carbon of four groups with a double bond among them is a unit as on the drawing, and has none", () => {
    // (the centre at the middle of a tetrahedron: O (double), F, Cl, Br - or with F and Cl swapped)
    const centre = (el: string, order: string[]) => {
      const atoms = [{ el }, ...order.map((e) => ({ el: e }))];
      const bonds = order.map((_, k) => ({ a1: 0, a2: k + 1, order: k === 0 ? 2 : 1 }));
      return cipIn3d({ atoms, bonds, xyz: [0, 0, 0, ...tetrahedron.flatMap((p) => p.map((v) => v * 0.63))] });
    };
    for (const el of ["P", "S"]) {
      const [one, other] = [centre(el, ["O", "F", "Cl", "Br"]).atoms["0"], centre(el, ["O", "Cl", "F", "Br"]).atoms["0"]];
      expect(new Set([one, other]), el).toEqual(new Set(["R", "S"]));
    }
    // (a carbon of four groups, one of them by a double bond, has five bonds - more than a carbon has. The drawing's rule takes an atom
    //  of four groups as a centre whatever the orders of its bonds, and 3D now takes it so too, where it once took only four single
    //  bonds: a unit, but the CIP names no tetrahedron with too many bonds, so it has no R or S and says it is unsure)
    expect(centre("C", ["O", "F", "Cl", "Br"])).toEqual({ atoms: {}, bonds: {}, said: { atoms: { "0": "unsure" }, bonds: {} } });
  });

  it("gives a double bond in a ring of eight atoms its E or Z, and one in a ring of six none - the same places otherwise", () => {
    // (C0=C1, each with an H and a ring neighbour: C7 on C0, C2 on C1 - on one side, cis, or on both - trans - then the rest of the ring, anywhere)
    const ring = (size: number, trans: boolean) => {
      const atoms = [...Array(size)].map(() => ({ el: "C" })).concat([{ el: "H" }, { el: "H" }]);
      const bonds = [...Array(size)].map((_, i) => ({ a1: i, a2: (i + 1) % size, order: i === 0 ? 2 : 1 }));
      bonds.push({ a1: 0, a2: size, order: 1 }, { a1: 1, a2: size + 1, order: 1 });
      const xyz = new Array(3 * (size + 2)).fill(0);
      const put = (i: number, p: number[]) => p.forEach((v, k) => (xyz[3 * i + k] = v));
      put(0, [0, 0, 0]);
      put(1, [1.34, 0, 0]);
      put(size - 1, [-0.5, 1.2, 0]);
      put(2, [1.84, trans ? -1.2 : 1.2, 0]);
      for (let i = 3; i < size - 1; i++) put(i, [i, 3 + i, 1]);
      put(size, [-0.5, -1.2, 0]);
      put(size + 1, [1.84, trans ? 1.2 : -1.2, 0]);
      return { atoms, bonds, xyz };
    };
    expect(cipIn3d(ring(8, false)).bonds).toEqual({ "0": "Z" });
    expect(cipIn3d(ring(8, true)).bonds).toEqual({ "0": "E" });
    expect(cipIn3d(ring(6, false)).bonds).toEqual({});
    expect(cipIn3d(ring(6, true)).bonds).toEqual({});
  });

  it("shows an allene's axis once, and gives neither of its double bonds an E or Z of its own", () => {
    // (1,3-dichloroallene along x: C0=C1=C2, Cl and H on C0 in the xy plane, Cl and H on C2 in the xz plane - an axis of chirality)
    const allene = (flip: boolean) => ({
      atoms: [{ el: "C" }, { el: "C" }, { el: "C" }, { el: "Cl" }, { el: "H" }, { el: "Cl" }, { el: "H" }],
      bonds: [
        { a1: 0, a2: 1, order: 2 },
        { a1: 1, a2: 2, order: 2 },
        { a1: 0, a2: 3, order: 1 },
        { a1: 0, a2: 4, order: 1 },
        { a1: 2, a2: 5, order: 1 },
        { a1: 2, a2: 6, order: 1 },
      ],
      xyz: [-1.31, 0, 0, 0, 0, 0, 1.31, 0, 0, -1.9, 1.5, 0, -1.9, -1, 0, 1.9, 0, flip ? -1.5 : 1.5, 1.9, 0, flip ? 1 : -1],
    });
    const [a, b] = [cipIn3d(allene(false)).bonds, cipIn3d(allene(true)).bonds];
    // (one entry each, on the run's first double bond; the other double bond has none)
    expect(Object.keys(a)).toEqual(["0"]);
    expect(Object.keys(b)).toEqual(["0"]);
    expect(new Set([a["0"], b["0"]])).toEqual(new Set(["Ra", "Sa"]));
  });

  it("reads a butatriene's cis or trans where its groups lie in one plane, and none where the two ends are turned square to each other", () => {
    // (1,4-dichlorobutatriene along x: Cl and H on C0 in the xy plane; on C3 in the xy plane - flat - or the xz plane - square)
    const butatriene = (cl3: number[], h3: number[]) => ({
      atoms: [{ el: "C" }, { el: "C" }, { el: "C" }, { el: "C" }, { el: "Cl" }, { el: "H" }, { el: "Cl" }, { el: "H" }],
      bonds: [
        { a1: 0, a2: 1, order: 2 },
        { a1: 1, a2: 2, order: 2 },
        { a1: 2, a2: 3, order: 2 },
        { a1: 0, a2: 4, order: 1 },
        { a1: 0, a2: 5, order: 1 },
        { a1: 3, a2: 6, order: 1 },
        { a1: 3, a2: 7, order: 1 },
      ],
      xyz: [0, 0, 0, 1.3, 0, 0, 2.6, 0, 0, 3.9, 0, 0, -0.6, 1.1, 0, -0.6, -1.1, 0, ...cl3, ...h3],
    });
    expect(Object.values(cipIn3d(butatriene([4.5, 1.1, 0], [4.5, -1.1, 0])).bonds)).toEqual(["Z"]);
    expect(Object.values(cipIn3d(butatriene([4.5, -1.1, 0], [4.5, 1.1, 0])).bonds)).toEqual(["E"]);
    expect(cipIn3d(butatriene([4.5, 0, 1.1], [4.5, 0, -1.1]))).toEqual({ atoms: {}, bonds: {}, said: { atoms: {}, bonds: { "0": "flat" } } });
  });
});

describe("an allene's axis in 3D: when there is none, and why", () => {
  // (along x: F 0 on C1 1, the middle 2, C3 3 with F 4; the H's 5 on C1 and 6 on C3 - or, `alike`, a second H for C3's F. C1's groups in
  //  the plane z = 0; C3's turned about x by `deg`. The middle a C, or as `middle` says)
  const allene = (deg: number, middle: { el: string; charge?: number } = { el: "C" }, alike = false) => {
    const t = (deg * Math.PI) / 180;
    const [fy, fz] = [Math.cos(t) * 1.2, Math.sin(t) * 1.2];
    return {
      atoms: [{ el: "F" }, { el: "C" }, middle, { el: "C" }, { el: alike ? "H" : "F" }, { el: "H" }, { el: "H" }],
      bonds: [
        { a1: 0, a2: 1, order: 1 },
        { a1: 1, a2: 2, order: 2 },
        { a1: 2, a2: 3, order: 2 },
        { a1: 3, a2: 4, order: 1 },
        { a1: 1, a2: 5, order: 1 },
        { a1: 3, a2: 6, order: 1 },
      ],
      xyz: [-0.8, 1.2, 0, 0, 0, 0, 1.3, 0, 0, 2.6, 0, 0, 3.4, fy, fz, -0.8, -1.2, 0, 3.4, -fy, -fz],
    };
  };

  it("says of an allene whose two ends' planes are one plane that its places give it no hand, as of a centre whose groups lie flat", () => {
    // (1,3-difluoroallene flat, its F's half a turn apart or together: an axis - each end's two groups unlike - but no hand read)
    for (const deg of [180, 0]) expect(cipIn3d(allene(deg)), `${deg}`).toEqual({ atoms: {}, bonds: {}, said: { atoms: {}, bonds: { "1": "flat" } } });
    // (1-fluoroallene flat: C3's two groups alike, no axis at all - nothing said)
    expect(cipIn3d(allene(180, { el: "C" }, true))).toEqual({ atoms: {}, bonds: {} });
    // (turned a quarter turn: a hand, nothing said)
    expect(cipIn3d(allene(90)).said).toBeUndefined();
  });

  it("reads an axis through a middle C or N+ alone, as the drawing and SMILES do: a neutral N, or an S, between two double bonds is no allene's middle", () => {
    // (a 2-azaallenium, its N+ in line between two double bonds as an allene's C: an axis, its sense by the turn)
    const nPlus = (deg: number) => runsIn3dOf(allene(deg, { el: "N", charge: 1 })).axes;
    expect(nPlus(90).map((x) => x.atoms)).toEqual([[1, 3]]);
    expect(nPlus(-90)[0].sense).toBe(-nPlus(90)[0].sense);
    // (the same with a neutral N - an N with four bonds and no charge, a file that lost its charge - or an S: no run, no axis, no E or Z)
    for (const el of ["N", "S"]) {
      expect(cipIn3d(allene(90, { el })).bonds, el).toEqual({});
      expect(runsIn3dOf(allene(90, { el })).axes, el).toEqual([]);
    }
  });

  it("says of a phosphine whose P lies flat among its three groups that its places give it none; a pyramid's is read", () => {
    // (ethyl(methyl)phosphine's P, its heavy atoms and its H: C, C and H round it in the plane z = 0, or it a pyramid's height above them)
    const phosphine = (z: number) => ({
      atoms: [{ el: "P" }, { el: "C" }, { el: "C" }, { el: "H" }, { el: "C" }],
      bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }, { a1: 0, a2: 3, order: 1 }, { a1: 2, a2: 4, order: 1 }],
      xyz: [0, 0, z, 1.8, 0, 0, -0.9, 1.55, 0, -0.7, -1.2, 0, -2.4, 1.5, 0],
    });
    expect(cipIn3d(phosphine(0))).toEqual({ atoms: {}, bonds: {}, said: { atoms: { "0": "flat" }, bonds: {} } });
    expect(Object.keys(cipIn3d(phosphine(0.9)).atoms)).toEqual(["0"]);
  });

  it("reads no E or Z across an ylide's C=S in 3D, nor says why: its S is no trigonal-planar end, as identity has it", () => {
    // (CH3-CH=S(CH3)-CH2CH3, every atom in the plane z = 0 but the ethyl's: the C's methyl and the S's ethyl on one side, as a Z would
    //  stand - no unit there, so nothing)
    const ylide = {
      atoms: [{ el: "C" }, { el: "C" }, { el: "S" }, { el: "C" }, { el: "C" }, { el: "H" }, { el: "C" }],
      bonds: [
        { a1: 0, a2: 1, order: 1 },
        { a1: 1, a2: 2, order: 2 },
        { a1: 2, a2: 3, order: 1 },
        { a1: 2, a2: 4, order: 1 },
        { a1: 1, a2: 5, order: 1 },
        { a1: 4, a2: 6, order: 1 },
      ],
      xyz: [-0.8, 1.2, 0, 0, 0, 0, 1.6, 0, 0, 2.4, -1.3, 0.6, 2.4, 1.3, 0.3, -0.6, -0.9, 0, 3.9, 1.3, 0.3],
    };
    const r = cipIn3d(ylide);
    expect(r.bonds).toEqual({});
    expect(r.said?.bonds ?? {}).toEqual({});
  });
});

describe("the units of a molecule in 3D are its drawing's", () => {
  /** A molecule of single bonds, given as its atoms, its bonds by pairs of atom numbers, and its places. */
  const single = (atoms: { el: string; charge?: number }[], pairs: number[][], xyz: number[]) => ({ atoms, bonds: pairs.map(([a1, a2]) => ({ a1, a2, order: 1 })), xyz });
  const mirrored = <M extends { xyz: number[] }>(m: M): M => ({ ...m, xyz: m.xyz.map((v, k) => (k % 3 === 0 ? -v : v)) });

  it("gives an amidine's C=N no E or Z, nor says why: its H moves between the two N and turns the bond, as on the drawing", () => {
    // (N,N'-dimethylacetamidine in the plane z = 0: C0(-C6H3)(=N1-C2H3)-N3H5-C4H3 - its CH3 groups' H left out, its NH's H placed)
    const amidine = {
      atoms: [{ el: "C" }, { el: "N" }, { el: "C" }, { el: "N" }, { el: "C" }, { el: "H" }, { el: "C" }],
      bonds: [
        { a1: 0, a2: 1, order: 2 },
        { a1: 1, a2: 2, order: 1 },
        { a1: 0, a2: 3, order: 1 },
        { a1: 3, a2: 4, order: 1 },
        { a1: 3, a2: 5, order: 1 },
        { a1: 0, a2: 6, order: 1 },
      ],
      xyz: [0, 0, 0, 1.17, 0.68, 0, 2.4, 0, 0, -1.17, 0.68, 0, -2.4, 0, 0, -1.17, 1.7, 0, 0, -1.5, 0],
    };
    expect(cipIn3d(amidine)).toEqual({ atoms: {}, bonds: {} });
  });

  it("gives an aluminate's Al of four different groups no R or S, nor says why: Al is no centre, its four groups not surely tetrahedral", () => {
    // (the methyl(bromo)(chloro)fluoroaluminate ion at the middle of a tetrahedron: CH3, F, Cl, Br - its CH3's H left out)
    const aluminate = single([{ el: "Al", charge: -1 }, { el: "C" }, { el: "F" }, { el: "Cl" }, { el: "Br" }], [[0, 1], [0, 2], [0, 3], [0, 4]], [0, 0, 0, ...tetrahedron.flatMap((p) => p.map((v) => v * 1.1))]);
    expect(cipIn3d(aluminate)).toEqual({ atoms: {}, bonds: {} });
  });

  // (2-methyl-1-chloroaziridine's N at the middle of a tetrahedron: Cl 1, the ring's CH2 3 and CH 4 with its methyl 5 - the ring's H
  //  left out - and the N's H 2 where the protonated one has it. Its amine's N, with a Cl on it in a ring of three, keeps its
  //  configuration: the protonated one gives its H up and takes it back on the same side, so it keeps it too)
  const aziridine = (protonated: boolean) => {
    const at = (p: number[], s: number) => p.map((v) => v * s);
    const xyz = [0, 0, 0, ...at(tetrahedron[0], 0.85), ...at(tetrahedron[1], 0.6), ...at(tetrahedron[2], 0.85), ...at(tetrahedron[3], 0.85), ...at(tetrahedron[3], 1.7)];
    const atoms = [{ el: "N", ...(protonated ? { charge: 1 } : {}) }, { el: "Cl" }, { el: "H" }, { el: "C" }, { el: "C" }, { el: "C" }];
    const m = single(atoms, [[0, 1], [0, 2], [0, 3], [0, 4], [3, 4], [4, 5]], xyz);
    return protonated ? m : { atoms: m.atoms.filter((_, i) => i !== 2), bonds: [[0, 1], [0, 2], [0, 3], [2, 3], [3, 4]].map(([a1, a2]) => ({ a1, a2, order: 1 })), xyz: xyz.filter((_, k) => k < 6 || k >= 9) };
  };

  it("reads a protonated amine's N where its amine's N keeps its configuration - an N-chloroaziridinium's - R or S as its amine's", () => {
    const [nh, n] = [cipIn3d(aziridine(true)).atoms["0"], cipIn3d(aziridine(false)).atoms["0"]];
    expect(nh).toBe(n);
    expect(new Set([nh, cipIn3d(mirrored(aziridine(true))).atoms["0"]])).toEqual(new Set(["R", "S"]));
  });

  it("reads a quinuclidinium's N as its amine's: a bridgehead of a small cage, held - its groups told apart by a methyl and an ethyl", () => {
    // (1-azabicyclo[2.2.2]octane along z: N0 at the top, C1 at the bottom; each bridge's atom by the N at height 0.75, by C1 at -0.75,
    //  the bridges a third of a turn apart - the first's carrying a methyl by the N, the second's an ethyl by C1. The carbons' H left out;
    //  the N's H, where it is protonated, on the axis above it)
    const cage = (protonated: boolean) => {
      const round = (k: number, r: number, z: number) => [r * Math.cos((2 * Math.PI * k) / 3), r * Math.sin((2 * Math.PI * k) / 3), z];
      const atoms = [{ el: "N", ...(protonated ? { charge: 1 } : {}) }, ...Array.from({ length: 10 }, () => ({ el: "C" }))];
      // (2, 3: the first bridge; 4, 5: the second; 6, 7: the third; 8 the methyl on 2; 9 and 10 the ethyl on 5)
      const xyz = [0, 0, 1.25, 0, 0, -1.25, ...round(0, 1.45, 0.75), ...round(0, 1.45, -0.75), ...round(1, 1.45, 0.75), ...round(1, 1.45, -0.75), ...round(2, 1.45, 0.75), ...round(2, 1.45, -0.75), ...round(0, 2.9, 1.2), ...round(1, 2.9, -1.2), ...round(1, 4.3, -0.9)];
      const pairs = [[0, 2], [2, 3], [3, 1], [0, 4], [4, 5], [5, 1], [0, 6], [6, 7], [7, 1], [2, 8], [5, 9], [9, 10]];
      return protonated ? single([...atoms, { el: "H" }], [...pairs, [0, 11]], [...xyz, 0, 0, 2.25]) : single(atoms, pairs, xyz);
    };
    const [nh, n] = [cipIn3d(cage(true)).atoms["0"], cipIn3d(cage(false)).atoms["0"]];
    expect(nh).toMatch(/^[RS]$/);
    expect(nh).toBe(n);
    expect(cipIn3d(mirrored(cage(true))).atoms["0"]).not.toBe(nh);
  });

  // (butan-2-ol: C2 at the middle of a tetrahedron, its H first; the H of its other groups left out, or, in `whole`, on them)
  const butanol = () => {
    const at = (k: number, d: number) => tetrahedron[k].map((v) => (v * d) / Math.sqrt(3));
    return single([{ el: "C" }, { el: "H" }, { el: "O" }, { el: "C" }, { el: "C" }, { el: "C" }], [[0, 1], [0, 2], [0, 3], [0, 4], [4, 5]], [0, 0, 0, ...at(0, 1.09), ...at(1, 1.43), ...at(2, 1.53), ...at(3, 1.53), ...at(3, 1.53).map((v, k) => v + [0.9, 0.9, 0.9][k])]);
  };

  it("reads a centre whose hydrogen is not there, where it is counted on it: butan-2-ol's two hands, as with the hydrogen", () => {
    const [one, other] = [cipIn3d(butanol()).atoms["0"], cipIn3d(mirrored(butanol())).atoms["0"]];
    expect(new Set([one, other])).toEqual(new Set(["R", "S"]));
    expect([without(butanol()), without(mirrored(butanol()))].map((m) => cipIn3d(m).atoms)).toEqual([{ "0": one }, { "0": other }]);
    // (not counted, a carbon of three groups is no centre; two counted, a CH2 is none)
    expect(cipIn3d(without(butanol(), false)).atoms).toEqual({});
    const ch2 = chfclbr(["H", "H", "Cl", "Br"]);
    expect(cipIn3d(without(ch2))).toEqual({ atoms: {}, bonds: {} });
  });

  it("says of a centre whose hydrogen is counted that its places give it none, its three other groups in a plane with it", () => {
    const m = without(chfclbr(["H", "F", "Cl", "Br"]));
    expect(cipIn3d({ ...m, xyz: [0, 0, 0, 1.3, 0, 0, -0.65, 1.13, 0, -0.65, -1.13, 0.02] })).toEqual({ atoms: {}, bonds: {}, said: { atoms: { "0": "flat" }, bonds: {} } });
  });

  it("says of a protonated amine's N that its hydrogen comes and goes where that is counted on it, as with the hydrogen there", () => {
    // (N-ethyl-N-methylpropan-1-aminium's N, at the middle of its tetrahedron: its H first, then methyl, ethyl's CH2, propyl's CH2)
    const at = (k: number, d: number) => tetrahedron[k].map((v) => v * d);
    const m = single([{ el: "N", charge: 1 } as { el: string }, { el: "H" }, ...Array.from({ length: 6 }, () => ({ el: "C" }))], [[0, 1], [0, 2], [0, 3], [0, 4], [3, 5], [4, 6], [6, 7]], [0, 0, 0, ...at(0, 0.6), ...at(1, 0.85), ...at(2, 0.85), ...at(3, 0.85), ...at(2, 1.7), ...at(3, 1.7), ...at(3, 2.55)]);
    expect([cipIn3d(m), cipIn3d(without(m))]).toEqual([1, 2].map(() => ({ atoms: {}, bonds: {}, said: { atoms: { "0": "exchanges" }, bonds: {} } })));
  });

  it("reads an allene's hand and a double bond's side where an end's hydrogen is counted on it", () => {
    const allene = {
      atoms: ["F", "C", "C", "C", "Cl", "H", "H"].map((el) => ({ el })),
      bonds: [[0, 1, 1], [1, 2, 2], [2, 3, 2], [3, 4, 1], [1, 5, 1], [3, 6, 1]].map(([a1, a2, order]) => ({ a1, a2, order })),
      xyz: [-0.8, 1.2, 0, 0, 0, 0, 1.3, 0, 0, 2.6, 0, 0, 3.4, 0, 1.2, -0.6, -0.9, 0, 3.2, 0, -0.9],
    };
    const labels = [allene, mirrored(allene)].map((m) => cipIn3d(m).bonds);
    expect(new Set(labels.map((x) => x["1"]))).toEqual(new Set(["Ra", "Sa"]));
    expect([allene, mirrored(allene)].map((m) => cipIn3d(without(m)).bonds)).toEqual(labels);
    const ethene = {
      atoms: ["Cl", "C", "C", "F", "H", "H"].map((el) => ({ el })),
      bonds: [[0, 1, 1], [1, 2, 2], [2, 3, 1], [1, 4, 1], [2, 5, 1]].map(([a1, a2, order]) => ({ a1, a2, order })),
      xyz: [-0.7, 1.2, 0, 0, 0, 0, 1.33, 0, 0, 2.03, 1.2, 0, -0.5, -0.9, 0, 1.83, -0.9, 0],
    };
    expect([cipIn3d(ethene).bonds, cipIn3d(without(ethene)).bonds]).toEqual([{ "1": "Z" }, { "1": "Z" }]);
  });

  // (ferrocene's iron 0 between two rings of five, 1.65 A over and under it, carbons 1 to 5 and 6 to 10, each with its H but where `on`
  //  puts a group: one atom, or a CH(CH3)OH's, its carbon's places given)
  const ferrocene = (on: Record<number, string>) => {
    const atoms = [{ el: "Fe" }, ...Array.from({ length: 10 }, () => ({ el: "C" }))];
    const xyz = [0, 0, 0];
    const bonds: { a1: number; a2: number; order: number }[] = [];
    const round = (k: number, r: number) => [r * Math.cos((2 * Math.PI * k) / 5), r * Math.sin((2 * Math.PI * k) / 5)];
    for (const [ring, z] of [1.65, -1.65].entries()) for (let k = 0; k < 5; k++) {
      xyz.push(...round(k, 1.21), z);
      const c = 1 + 5 * ring + k;
      bonds.push({ a1: 0, a2: c, order: 1 }, { a1: c, a2: 1 + 5 * ring + ((k + 1) % 5), order: k === 0 || k === 2 ? 2 : 1 });
    }
    for (const [ring, z] of [1.65, -1.65].entries()) for (let k = 0; k < 5; k++) {
      const [c, el] = [1 + 5 * ring + k, on[1 + 5 * ring + k] ?? "H"];
      bonds.push({ a1: c, a2: atoms.length, order: 1 });
      xyz.push(...round(k, el === "H" ? 2.29 : 2.95), z);
      atoms.push({ el });
    }
    return { atoms, bonds, xyz };
  };

  it("takes no carbon of a ferrocene's rings for a centre: its bond to the iron is the ring's, not one of the carbon's four", () => {
    for (const on of [{ 1: "Cl" }, { 1: "Cl", 2: "Br" }] as Record<number, string>[]) expect(cipIn3d(ferrocene(on))).toEqual({ atoms: {}, bonds: {} });
    // (nor where its hydrogens are not there, counted or not)
    for (const counted of [true, false]) expect(cipIn3d(without(ferrocene({ 1: "Cl" }), counted))).toEqual({ atoms: {}, bonds: {} });
  });

  it("gives a centre beside a ferrocene's ring its bonds' own numbers, and says of a flat one that its places give it none", () => {
    // (1-ferrocenylethanol: the carbon on ring carbon 1, its O, CH3 and H last, in a plane with it)
    const m = ferrocene({ 1: "C" });
    const c = 11;
    const [x, y, z] = m.xyz.slice(3 * c, 3 * c + 3);
    const add = (el: string, to: number, at: number[]) => { m.bonds.push({ a1: to, a2: m.atoms.length, order: 1 }); m.atoms.push({ el }); m.xyz.push(...at); };
    add("O", c, [x + 0.45, y + 1.35, z]); add("C", c, [x + 0.5, y - 1.45, z]); add("H", c, [x + 1.09, y, z + 0.01]);
    add("H", m.atoms.length - 3, [x + 1.4, y + 1.4, z]);
    const methyl = m.atoms.length - 3;
    for (const [dx, dy, dz] of [[1.03, -0.36, 0], [-0.5, -0.36, 0.9], [-0.5, -0.36, -0.9]]) add("H", methyl, [x + 0.5 + dx, y - 1.45 + dy, z + dz]);
    expect(cipIn3d(m).said).toEqual({ atoms: { [c]: "flat" }, bonds: {} });
  });
});
