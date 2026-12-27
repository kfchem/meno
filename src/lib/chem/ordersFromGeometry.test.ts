import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readComponent } from "./ccd";
import { orderFromLength, ordersFromGeometry, work, type GeoAtom } from "./ordersFromGeometry";

// Molecules as RDKit's ETKDG and MMFF lay them out in 3D, hydrogens taken
// away but where said; each bond with the order its SMILES gives.
type Fixture = { atoms: [string, number, number, number][]; bonds: [number, number, number][] };
const MOLECULES: Record<string, Fixture> = {
  pyridine: { atoms: [["C", 0.091, 1.18, 0.026], ["C", 1.234, 0.387, 0.027], ["C", 1.077, -0.989, -0.004], ["N", -0.124, -1.608, -0.036], ["C", -1.215, -0.812, -0.036], ["C", -1.16, 0.572, -0.006]], bonds: [[0, 1, 2], [1, 2, 1], [2, 3, 2], [3, 4, 1], [4, 5, 2], [5, 0, 1]] },
  "acetic acid": { atoms: [["C", -0.934, -0.06, -0.23], ["C", 0.494, 0.279, 0.047], ["O", 1.033, 1.357, -0.136], ["O", 1.181, -0.764, 0.546]], bonds: [[0, 1, 1], [1, 2, 2], [1, 3, 1]] },
  acetonitrile: { atoms: [["C", -0.486, 0.008, -0.009], ["C", 0.975, -0.015, 0.018], ["N", 2.135, -0.033, 0.039]], bonds: [[0, 1, 1], [1, 2, 3]] },
  "dimethyl sulfone": { atoms: [["C", -1.286, -0.337, -0.514], ["S", 0.013, 0.787, -0.065], ["C", 1.276, -0.291, 0.565], ["O", 0.515, 1.394, -1.282], ["O", -0.465, 1.602, 1.035]], bonds: [[0, 1, 1], [1, 2, 1], [1, 3, 2], [1, 4, 2]] },
  "N-methylacetamide": { atoms: [["C", -1.888, -0.103, -0.007], ["N", -0.489, -0.408, -0.172], ["C", 0.48, 0.434, 0.324], ["C", 1.886, 0.025, -0.024], ["O", 0.239, 1.441, 0.981]], bonds: [[0, 1, 1], [1, 2, 1], [2, 3, 1], [2, 4, 2]] },
  "benzene, with its hydrogens": { atoms: [["C", 0.804, -1.14, -0.008], ["C", 1.389, 0.126, -0.028], ["C", 0.585, 1.266, -0.02], ["C", -0.804, 1.14, 0.008], ["C", -1.389, -0.126, 0.028], ["C", -0.585, -1.266, 0.02], ["H", 1.43, -2.028, -0.015], ["H", 2.471, 0.224, -0.05], ["H", 1.041, 2.252, -0.035], ["H", -1.43, 2.028, 0.015], ["H", -2.471, -0.224, 0.05], ["H", -1.041, -2.252, 0.035]], bonds: [[0, 1, 1], [1, 2, 2], [2, 3, 1], [3, 4, 2], [4, 5, 1], [5, 0, 2], [0, 6, 1], [1, 7, 1], [2, 8, 1], [3, 9, 1], [4, 10, 1], [5, 11, 1]] },
};
const nitromethane: Fixture = { atoms: [["C", -0.642, -0.085, -0.09], ["N", 0.82, 0.108, 0.107], ["O", 1.496, -0.904, 0.327], ["O", 1.245, 1.268, 0.055]], bonds: [[0, 1, 1], [1, 2, 1], [1, 3, 2]] };

const atomsOf = (f: Fixture): GeoAtom[] => f.atoms.map(([el, x, y, z]) => ({ el, x, y, z }));
const bondsOf = (f: Fixture) => f.bonds.map(([a1, a2]) => ({ a1, a2 }));
/** Each atom's double bonds, as given: a ring's Kekulé structures are all right. */
const doubles = (f: Fixture, orders: number[]) => f.atoms.map((_, i) => f.bonds.filter(([a, b], k) => (a === i || b === i) && orders[k] === 2).length);

describe("bond orders estimated from where atoms stand", () => {
  it("reads a bond's length as an order, by the bond-type covalent radii", () => {
    expect(orderFromLength("C", "C", 1.54)).toBe(1);
    expect(orderFromLength("C", "C", 1.34)).toBeCloseTo(2, 1);
    expect(orderFromLength("C", "C", 1.2)).toBeCloseTo(3, 1);
    const ring = orderFromLength("C", "C", 1.39)!;
    expect(ring).toBeGreaterThan(1.5);
    expect(ring).toBeLessThan(2);
    // (hydrogen has no double-bond radius)
    expect(orderFromLength("C", "H", 1.09)).toBeNull();
  });

  it.each(Object.entries(MOLECULES))("gives %s its orders", (_, f) => {
    const r = ordersFromGeometry(atomsOf(f), bondsOf(f));
    expect(r.decided).toBe(true);
    expect(doubles(f, r.orders)).toEqual(doubles(f, f.bonds.map((b) => b[2])));
    expect(r.orders.filter((o) => o === 3).length).toBe(f.bonds.filter((b) => b[2] === 3).length);
  });

  it("gives a nitro group its N=O, the charge on its nitrogen and back on its other oxygen", () => {
    const r = ordersFromGeometry(atomsOf(nitromethane), bondsOf(nitromethane));
    expect(r.orders.slice(1).sort()).toEqual([1, 2]);
    expect(r.charges[1]).toBe(1);
    expect(r.charges.reduce((s, c) => s + c, 0)).toBe(0);
  });

  it("gives an azide, its hydrogens not there, N=N+=N- - neutral, as phenyl azide and zidovudine are; and a diazo group C=N+=N-", () => {
    // (laid out by RDKit's ETKDG and MMFF, hydrogens taken away; azides are neutral, R-N=N+=N-: the
    // terminal nitrogen carries the charge back - left without it, it reads as R-N=N+=NH, a cation)
    const phenylAzide: Fixture = { atoms: [["N", 3.631, 0.136, 0.99], ["N", 2.906, -0.075, 0.135], ["N", 2.125, -0.31, -0.808], ["C", 0.784, -0.152, -0.433], ["C", 0.055, -1.239, 0.061], ["C", -1.286, -1.087, 0.421], ["C", -1.909, 0.152, 0.277], ["C", -1.195, 1.237, -0.231], ["C", 0.145, 1.083, -0.59]], bonds: [[0, 1, 2], [1, 2, 2], [2, 3, 1], [3, 4, 1], [4, 5, 2], [5, 6, 1], [6, 7, 2], [7, 8, 1], [8, 3, 2]] };
    const zidovudine: Fixture = { atoms: [["C", 3.531, -1.629, -1.15], ["C", 2.841, -0.482, -0.487], ["C", 1.559, -0.49, -0.103], ["N", 0.959, 0.592, 0.513], ["C", -0.447, 0.577, 0.903], ["C", -1.337, 1.38, -0.038], ["C", -2.671, 0.676, 0.078], ["N", -3.456, 1.273, 1.186], ["N", -3.371, 0.798, 2.333], ["N", -3.294, 0.368, 3.385], ["C", -2.257, -0.784, 0.284], ["C", -2.11, -1.552, -1.037], ["O", -3.358, -1.639, -1.71], ["O", -0.973, -0.764, 0.94], ["C", 1.663, 1.762, 0.768], ["O", 1.171, 2.76, 1.289], ["N", 2.978, 1.76, 0.389], ["C", 3.635, 0.743, -0.239], ["O", 4.808, 0.837, -0.582]], bonds: [[0, 1, 1], [1, 2, 2], [2, 3, 1], [3, 4, 1], [4, 5, 1], [5, 6, 1], [6, 7, 1], [7, 8, 2], [8, 9, 2], [6, 10, 1], [10, 11, 1], [11, 12, 1], [10, 13, 1], [3, 14, 1], [14, 15, 2], [14, 16, 1], [16, 17, 1], [17, 18, 2], [17, 1, 1], [13, 4, 1]] };
    // (and a diazo group, C=N+=N-, as ethyl diazoacetate's: its C-N 1.31 A, N-N 1.14 A)
    const ethylDiazoacetate: Fixture = { atoms: [["C", -2.134, 0.594, 0.039], ["C", -1.275, -0.657, 0.048], ["O", 0.025, -0.36, 0.577], ["C", 0.924, 0.069, -0.323], ["O", 0.802, 0.265, -1.514], ["C", 2.19, 0.328, 0.389], ["N", 3.173, -0.459, 0.03], ["N", 4.039, -1.142, -0.261]], bonds: [[0, 1, 1], [1, 2, 1], [2, 3, 1], [3, 4, 2], [3, 5, 1], [5, 6, 2], [6, 7, 2]] };
    for (const [f, [inner, middle, end]] of [[phenylAzide, [2, 1, 0]], [zidovudine, [7, 8, 9]], [ethylDiazoacetate, [5, 6, 7]]] as [Fixture, number[]][]) {
      const r = ordersFromGeometry(atomsOf(f), bondsOf(f));
      expect(r.decided).toBe(true);
      expect(doubles(f, r.orders)).toEqual(doubles(f, f.bonds.map((b) => b[2])));
      expect([r.charges[inner], r.charges[middle], r.charges[end]]).toEqual([0, 1, -1]);
      expect(r.charges.reduce((s, c) => s + c, 0)).toBe(0);
    }
  });

  it("holds through the noise of an X-ray structure's coordinates", () => {
    const f = MOLECULES.pyridine;
    // (each coordinate moved by up to 0.02 A, the same way each run)
    const shaken = atomsOf(f).map((a, i) => ({ ...a, x: a.x + 0.02 * Math.sin(i * 1.7), y: a.y + 0.02 * Math.cos(i * 2.3), z: a.z + 0.02 * Math.sin(i * 0.9) }));
    const r = ordersFromGeometry(shaken, bondsOf(f));
    expect(r.decided).toBe(true);
    expect(doubles(f, r.orders)).toEqual([1, 1, 1, 1, 1, 1]);
  });

  it("leaves a bond to a metal single, and the rest as without it", () => {
    const f = MOLECULES.pyridine;
    // (zinc 2.0 A out from the nitrogen, away from the ring's centre)
    const zinc = { el: "Zn", x: -0.25, y: -3.6, z: -0.07 };
    const r = ordersFromGeometry([...atomsOf(f), zinc], [...bondsOf(f), { a1: 3, a2: 6 }]);
    expect(r.decided).toBe(true);
    expect(r.orders[6]).toBe(1);
    expect(doubles(f, r.orders.slice(0, 6))).toEqual([1, 1, 1, 1, 1, 1]);
  });

  it("gives SbPh3 three aromatic rings and no charge, as AsPh3: an Sb's bonds count in its neighbours' valences (foundation part 3, B3)", () => {
    // (three phenyls round the metalloid, pyramidal - C-E-C 96 degrees - each ring in a plane through its E-C bond, C-C 1.39 A;
    //  laid out here by hand, no program's places)
    const triaryl = (el: string, length: number, withH: boolean): { atoms: GeoAtom[]; bonds: { a1: number; a2: number }[] } => {
      const atoms: GeoAtom[] = [{ el, x: 0, y: 0, z: 0 }];
      const bonds: { a1: number; a2: number }[] = [];
      const tilt = Math.asin(Math.sqrt((1 - Math.cos((96 * Math.PI) / 180)) / 1.5));
      for (let k = 0; k < 3; k++) {
        const phi = (2 * Math.PI * k) / 3;
        const dir = [Math.sin(tilt) * Math.cos(phi), Math.sin(tilt) * Math.sin(phi), -Math.cos(tilt)];
        const across = [-Math.sin(phi), Math.cos(phi), 0];
        const centre = dir.map((d) => (length + 1.39) * d);
        const from = atoms.length;
        for (let i = 0; i < 6; i++) {
          const t = (i * Math.PI) / 3;
          const [x, y, z] = centre.map((c, j) => c + 1.39 * (-Math.cos(t) * dir[j] + Math.sin(t) * across[j]));
          atoms.push({ el: "C", x, y, z });
          bonds.push({ a1: from + i, a2: from + ((i + 1) % 6) });
        }
        bonds.push({ a1: 0, a2: from });
        // (each ring carbon but the one bonded to E with its H, 1.08 A out from the ring's centre)
        if (withH)
          for (let i = 1; i < 6; i++) {
            const t = (i * Math.PI) / 3;
            const [x, y, z] = centre.map((c, j) => c + 2.47 * (-Math.cos(t) * dir[j] + Math.sin(t) * across[j]));
            bonds.push({ a1: from + i, a2: atoms.length });
            atoms.push({ el: "H", x, y, z });
          }
      }
      return { atoms, bonds };
    };
    for (const withH of [false, true])
      for (const [el, length] of [["As", 1.96], ["Sb", 2.15]] as const) {
        const m = triaryl(el, length, withH);
        const r = ordersFromGeometry(m.atoms, m.bonds);
        const what = `${el}${withH ? " with its hydrogens" : ""}`;
        expect(r.decided, what).toBe(true);
        expect(r.charges.every((c) => c === 0), what).toBe(true);
        // (each ring carbon on one double bond: three aromatic rings; the bonds to the metalloid single)
        const doubled = m.atoms.map((a, i) => (a.el === "C" ? m.bonds.filter((b, k) => (b.a1 === i || b.a2 === i) && r.orders[k] === 2).length : 0));
        expect(doubled.filter((_, i) => m.atoms[i].el === "C"), what).toEqual(Array(18).fill(1));
        expect(doubled[0], what).toBe(0);
      }
  });

  it("gives a stibine oxide its one Sb=O, as an arsine oxide its As=O", () => {
    // (Me3E=O laid out by hand: E at the origin, its O straight up at a double bond's length, its methyls below at a single bond's)
    for (const [el, eo, ec] of [["As", 1.66, 1.95], ["Sb", 1.85, 2.13]] as const) {
      const tilt = (109.5 * Math.PI) / 180;
      const atoms: GeoAtom[] = [
        { el, x: 0, y: 0, z: 0 },
        { el: "O", x: 0, y: 0, z: eo },
        ...[0, 1, 2].map((k) => ({ el: "C", x: ec * Math.sin(tilt) * Math.cos((2 * Math.PI * k) / 3), y: ec * Math.sin(tilt) * Math.sin((2 * Math.PI * k) / 3), z: ec * Math.cos(tilt) })),
      ];
      const r = ordersFromGeometry(atoms, [{ a1: 0, a2: 1 }, { a1: 0, a2: 2 }, { a1: 0, a2: 3 }, { a1: 0, a2: 4 }]);
      expect(r.decided, el).toBe(true);
      expect(r.orders, el).toEqual([2, 1, 1, 1]);
      expect(r.charges.every((c) => c === 0), el).toBe(true);
    }
  });

  it("leaves a metal's bond out of what its neighbour counts: acetone bound to Zn through its O keeps its C=O", () => {
    // (laid out by hand; were Zn's bond counted, the O would have two neighbours and no double bond to give)
    const atoms: GeoAtom[] = [
      { el: "C", x: 0, y: 0, z: 0 },
      { el: "O", x: 0, y: 1.22, z: 0 },
      { el: "C", x: -1.28, y: -0.74, z: 0 },
      { el: "C", x: 1.28, y: -0.74, z: 0 },
      { el: "Zn", x: 0, y: 3.22, z: 0 },
    ];
    const r = ordersFromGeometry(atoms, [{ a1: 0, a2: 1 }, { a1: 0, a2: 2 }, { a1: 0, a2: 3 }, { a1: 1, a2: 4 }]);
    expect(r.decided).toBe(true);
    expect(r.orders).toEqual([2, 1, 1, 1]);
  });

  it("counts a ring's pi electrons as a drawing's: a tellurophene, a phosphole and an arsole get their two C=C where a thiophene does", () => {
    // (a flat five-ring E-C=C-C=C, its hydrogens not there, laid out by hand: the C-C bonds at 2 and 3 apart along x, each C angle
    //  112 degrees, E on the axis at its own E-C length. Its E gives the ring a lone pair - two electrons - as a pyrrole's N and a
    //  thiophene's S do, so with two C=C it has six, 4n+2: aromatic, by the rule a drawing is read by. With its three C-C bonds all
    //  at 1.43 A - between a single bond and a double by their length - that ring's credit is what gives the diene over single
    //  bonds all round, and it is the same credit whichever of these elements the ring has)
    const ring = (el: string, ec: number, cc: number, withH: boolean, eh?: number): { atoms: GeoAtom[]; bonds: { a1: number; a2: number }[] } => {
      const turn = (68 * Math.PI) / 180;
      const c2 = [cc / 2, 0];
      const c1 = [c2[0] + cc * Math.cos(turn), cc * Math.sin(turn)];
      const places = [[0, c1[1] + Math.sqrt(ec * ec - c1[0] * c1[0])], c1, c2, [-c2[0], 0], [-c1[0], c1[1]]];
      const atoms: GeoAtom[] = places.map(([x, y], i) => ({ el: i ? "C" : el, x, y, z: 0 }));
      const bonds = places.map((_, i) => ({ a1: i, a2: (i + 1) % 5 }));
      if (withH) {
        // (each carbon's H 1.08 A out from the ring's centre, and E's, where it has one, `eh` out)
        const centre = places.reduce((s, [, y]) => s + y, 0) / 5;
        for (let i = 0; i < 5; i++) {
          const out = i ? 1.08 : eh;
          if (out == null) continue;
          const [x, y] = places[i];
          const d = Math.hypot(x, y - centre);
          bonds.push({ a1: i, a2: atoms.length });
          atoms.push({ el: "H", x: x + (out * x) / d, y: y + (out * (y - centre)) / d, z: 0 });
        }
      }
      return { atoms, bonds };
    };
    // (each E-C bond a little shorter than its single-bond radii's sum, as in these rings)
    const lengths = { O: 1.36, N: 1.37, S: 1.71, Se: 1.86, P: 1.78, As: 1.9, Te: 2.05 } as const;
    for (const [el, ec] of Object.entries(lengths)) {
      const m = ring(el, ec, 1.43, false);
      const r = ordersFromGeometry(m.atoms, m.bonds);
      expect(r.decided, el).toBe(true);
      // (C1=C2 and C3=C4: each carbon on one double bond, E on none)
      const doubled = m.atoms.map((_, i) => m.bonds.filter((b, k) => (b.a1 === i || b.a2 === i) && r.orders[k] === 2).length);
      expect(doubled, el).toEqual([0, 1, 1, 1, 1]);
      expect(r.charges.every((c) => c === 0), el).toBe(true);
    }
    // (and with C-C bonds of 1.40 A, plainly between, with their hydrogens - a phosphole's P-H 1.42 A - and without: the diene, as before)
    for (const withH of [false, true])
      for (const [el, eh] of [["S"], ["P", 1.42], ["Te"]] as const) {
        const m = ring(el, lengths[el], 1.4, withH, eh);
        const r = ordersFromGeometry(m.atoms, m.bonds);
        const doubled = m.atoms.slice(0, 5).map((_, i) => m.bonds.filter((b, k) => (b.a1 === i || b.a2 === i) && r.orders[k] === 2).length);
        expect(r.decided, el).toBe(true);
        expect(doubled, el).toEqual([0, 1, 1, 1, 1]);
      }
  });

  it("is not decided where a carbon's shape asks a double bond it cannot have", () => {
    // (a carbon flat among three chlorines: a radical, as drawn, or a cation)
    const atoms: GeoAtom[] = [
      { el: "C", x: 0, y: 0, z: 0 },
      { el: "Cl", x: 1.76, y: 0, z: 0 },
      { el: "Cl", x: -0.88, y: 1.524, z: 0 },
      { el: "Cl", x: -0.88, y: -1.524, z: 0 },
    ];
    const r = ordersFromGeometry(atoms, [{ a1: 0, a2: 1 }, { a1: 0, a2: 2 }, { a1: 0, a2: 3 }]);
    expect(r.decided).toBe(false);
    expect(r.orders).toEqual([1, 1, 1]);
  });
  it("with its hydrogens: an ion's own valences only where they are asked for; the atoms it did not settle told", () => {
    const methanethiolate: GeoAtom[] = [{ el: "C", x: 0, y: 0, z: 0 }, { el: "S", x: 1.83, y: 0, z: 0 }, ...[0, 1, 2].map((k) => ({ el: "H", x: -0.36, y: 1.03 * Math.cos((k * 2 * Math.PI) / 3), z: 1.03 * Math.sin((k * 2 * Math.PI) / 3) }))];
    const bonds = [1, 2, 3, 4].map((a2) => ({ a1: 0, a2 }));
    const cyanide: GeoAtom[] = [{ el: "C", x: 0, y: 0, z: 0 }, { el: "N", x: 1.16, y: 0, z: 0 }];
    const read = (atoms: GeoAtom[], b: { a1: number; a2: number }[], ions: boolean) => { const r = ordersFromGeometry(atoms, b, { hydrogens: true, ions }); return [r.orders, r.charges, r.open]; };
    expect(read(methanethiolate, bonds, true)).toEqual([[1, 1, 1, 1], [0, -1, 0, 0, 0], []]);
    expect(read(cyanide, [{ a1: 0, a2: 1 }], true)).toEqual([[3], [-1, 0], []]);
    expect(read(cyanide, [{ a1: 0, a2: 1 }], false)[2]).toEqual([0, 1]);
  });

  it("a search of no more nodes than it is given: the part it gave up on told, its bonds single", () => {
    const f = MOLECULES.pyridine;
    const r = ordersFromGeometry(atomsOf(f), bondsOf(f), { most: 3 });
    expect([r.decided, new Set(r.tired).size, r.orders.every((o) => o === 1)]).toEqual([false, 6, true]);
    expect(ordersFromGeometry(atomsOf(f), bondsOf(f), { most: 1000 }).tired).toEqual([]);
  });

  it("estimates a large molecule in time in step with its size", () => {
    // (copies of an amide, pyridine and nitromethane 10 A apart, no H: each
    // part looked through every flat ring, and each oxygen held singly
    // through every bond - 7 s for 88 000 atoms of a protein. Eight times the
    // copies now take about eight times as long, not sixty-four)
    const parts = [MOLECULES["N-methylacetamide"], MOLECULES.pyridine, nitromethane];
    const many = (n: number) => {
      const atoms: GeoAtom[] = [];
      const bonds: { a1: number; a2: number }[] = [];
      for (let k = 0; k < n; k++) {
        const f = parts[k % parts.length];
        const first = atoms.length;
        for (const [el, x, y, z] of f.atoms) atoms.push({ el, x: x + 10 * (k % 40), y: y + 10 * Math.floor(k / 40), z });
        for (const [a1, a2] of f.bonds) bonds.push({ a1: first + a1, a2: first + a2 });
      }
      return { atoms, bonds, nitro: Math.floor(n / parts.length) };
    };
    const run = (m: ReturnType<typeof many>) => {
      const r = ordersFromGeometry(m.atoms, m.bonds);
      // (each nitro group's nitrogen charged, and an oxygen of each, as on its own)
      expect(r.charges.filter((c) => c === 1).length).toBe(m.nitro);
      expect(r.charges.filter((c) => c === -1).length).toBe(m.nitro);
    };
    // (steps counted, not time: a ratio of seconds is missed on a busy machine)
    const steps = (m: ReturnType<typeof many>) => {
      work.steps = 0;
      run(m);
      return work.steps;
    };
    const small = steps(many(240));
    const large = steps(many(1920));
    expect(small).toBeGreaterThan(0);
    // (eight times the copies: about eight times the steps, not sixty-four)
    expect(large / small).toBeLessThan(10);
  });
});

// A middle atom with its neighbours round it, laid out by hand: two or three in its plane 120 degrees apart, or as a tetrahedron's corners.
type Around = [el: string, length: number];
const TETRA = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map((v) => v.map((x) => x / Math.sqrt(3)));
const round = (el: string, around: Around[], shape: "plane" | "corners"): { atoms: GeoAtom[]; bonds: { a1: number; a2: number }[] } => ({
  atoms: [{ el, x: 0, y: 0, z: 0 }, ...around.map(([e, d], k) => { const v = shape === "plane" ? [Math.cos((k * 2 * Math.PI) / 3), Math.sin((k * 2 * Math.PI) / 3), 0] : TETRA[k]; return { el: e, x: d * v[0], y: d * v[1], z: d * v[2] }; })],
  bonds: around.map((_, k) => ({ a1: 0, a2: k + 1 })),
});
const ordersOf = (m: ReturnType<typeof round>, held?: ReadonlySet<number>) => { const r = ordersFromGeometry(m.atoms, m.bonds, held && { held }); return r.decided ? r.orders : null; };

describe("a group of heavy atoms that has one reading, whatever its lengths", () => {
  it("two oxygens at an end of a carbon are an acid's: one C=O, to the nearer, and never two C-OH", () => {
    // (as it should be; both as long as a C-OH, and pyramidal; one far too near and one far too far)
    for (const [a, b] of [[1.23, 1.32], [1.44, 1.55], [1.43, 1.42], [0.83, 1.8], [1.75, 0.87]])
      for (const shape of ["plane", "corners"] as const) {
        const r = ordersOf(round("C", [["C", 1.52], ["O", a], ["O", b]], shape))!;
        expect(r[0], `${a} ${b} ${shape}`).toBe(1);
        expect([r[1], r[2]].sort(), `${a} ${b} ${shape}`).toEqual([1, 2]);
        if (a > 1.2 && b > 1.2) expect(r[a < b ? 1 : 2], `${a} ${b} ${shape}`).toBe(2);
      }
  });

  it("nor a C=C in its place: a chain's end C, C, O and O whose C-C reads as double", () => {
    // (CH3-CH2-COOH with its CH2-C drawn in to 1.30 A)
    const m = round("C", [["C", 1.3], ["O", 1.42], ["O", 1.4]], "plane");
    const chain = { atoms: [...m.atoms, { el: "C", x: 2.1, y: 1.3, z: 0 }], bonds: [...m.bonds, { a1: 1, a2: 4 }] };
    expect(ordersFromGeometry(chain.atoms, chain.bonds).orders).toEqual([1, 1, 2, 1]);
  });

  it("a nitro group, a phosphate, a phosphonate, a sulfonate, a sulfonamide, a sulfinic acid, an amide, an amidine and a guanidine", () => {
    // (lengths all as long as a single bond, but for the one that is to be double, a little less so)
    const cases: [string, ReturnType<typeof round>, number[]][] = [
      ["nitro", round("N", [["C", 1.48], ["O", 1.45], ["O", 1.4]], "corners"), [1, 1, 2]],
      ["phosphate", round("P", [["O", 1.9], ["O", 1.92], ["O", 2.0], ["O", 2.1]], "corners"), [2, 1, 1, 1]],
      ["phosphonate", round("P", [["C", 1.8], ["O", 1.7], ["O", 1.6], ["O", 1.75]], "corners"), [1, 1, 2, 1]],
      ["phosphonic acid, its H on P", round("P", [["O", 1.6], ["O", 1.55], ["O", 1.62]], "corners"), [1, 2, 1]],
      ["sulfonate", round("S", [["C", 1.77], ["O", 1.7], ["O", 1.6], ["O", 1.65]], "corners"), [1, 1, 2, 2]],
      // (the N nearer than the O's: no S=N)
      ["sulfonamide", round("S", [["C", 1.77], ["N", 1.4], ["O", 1.6], ["O", 1.65]], "corners"), [1, 1, 2, 2]],
      ["sulfinic acid", round("S", [["C", 1.77], ["O", 1.7], ["O", 1.6]], "corners"), [1, 1, 2]],
      ["amide", round("C", [["C", 1.4], ["O", 1.38], ["N", 1.3]], "plane"), [1, 2, 1]],
      ["amidine", round("C", [["C", 1.42], ["N", 1.45], ["N", 1.4]], "plane"), [1, 1, 2]],
      ["guanidine", round("C", [["N", 1.45], ["N", 1.44], ["N", 1.4]], "corners"), [1, 1, 1]],
    ];
    for (const [name, m, orders] of cases) expect(ordersOf(m), name).toEqual(orders);
    // (the last as three amines on a carbon: every length and the shape say so; one length that does not, and it is a guanidine's)
    expect(ordersOf(round("C", [["N", 1.45], ["N", 1.44], ["N", 1.36]], "corners"))).toEqual([1, 1, 2]);
  });

  it("where the shape and every length say a saturated carbon, a hemiaminal and an aminal stay what they are", () => {
    expect(ordersOf(round("C", [["C", 1.53], ["O", 1.42], ["N", 1.46]], "corners"))).toEqual([1, 1, 1]);
    expect(ordersOf(round("C", [["C", 1.53], ["N", 1.46], ["N", 1.46]], "corners"))).toEqual([1, 1, 1]);
  });

  it("two nitrogens on a C=C plainly a double bond's length leave it one; a ring's C-OH beside its N stays the aromatic ring's", () => {
    // (1,1-diamino-2-nitroethene's middle: C=C 1.36, C-N 1.40)
    expect(ordersOf(round("C", [["C", 1.33], ["N", 1.42], ["N", 1.42]], "plane"))).toEqual([2, 1, 1]);
    // (pyridine with an O 1.36 A out from the carbon beside its N: 2-hydroxypyridine, and at 1.24 A 2-pyridone)
    const f = MOLECULES.pyridine;
    const at = atomsOf(f);
    const centre = ["x", "y", "z"].map((d) => at.reduce((sum, a) => sum + a[d as "x"], 0) / 6);
    const out = ["x", "y", "z"].map((d, k) => at[2][d as "x"] - centre[k]);
    const withO = (length: number) => ordersFromGeometry([...at, { el: "O", x: at[2].x + (out[0] * length) / Math.hypot(...out), y: at[2].y + (out[1] * length) / Math.hypot(...out), z: at[2].z + (out[2] * length) / Math.hypot(...out) }], [...bondsOf(f), { a1: 2, a2: 6 }]).orders[6];
    expect([withO(1.36), withO(1.24)]).toEqual([1, 2]);
  });

  it("an oxygen bonded to what is not given is an ester's: the C=O is the other, though farther", () => {
    const m = round("C", [["C", 1.52], ["O", 1.3], ["O", 1.36]], "plane");
    expect(ordersOf(m)).toEqual([1, 2, 1]);
    expect(ordersOf(m, new Set([2]))).toEqual([1, 1, 2]);
    // (and a carbon with a fourth bond out of these is no acid's)
    expect(ordersOf(round("C", [["C", 1.53], ["O", 1.42], ["O", 1.42]], "corners"), new Set([0]))).toEqual([1, 1, 1]);
  });

  it("a carbon flat round one that is far off, and two spread between bonds as long as single ones, ask for no double bond", () => {
    expect(ordersOf(round("C", [["C", 1.53], ["C", 1.53], ["C", 2.3]], "plane"))).toEqual([1, 1, 1]);
    // (butane, 1.49 A and 120 degrees)
    const s = 1.49 * Math.sin(Math.PI / 3);
    const butane: GeoAtom[] = [{ el: "C", x: 0, y: 0, z: 0 }, { el: "C", x: s, y: 0.745, z: 0 }, { el: "C", x: 2 * s, y: 0, z: 0 }, { el: "C", x: 3 * s, y: 0.745, z: 0 }];
    expect(ordersFromGeometry(butane, [0, 1, 2].map((k) => ({ a1: k, a2: k + 1 }))).orders).toEqual([1, 1, 1]);
  });

  it("with its hydrogens there, each valence says it: no length is left out", () => {
    // (ethane drawn out to 2.0 A)
    const r = ordersFromGeometry([{ el: "C", x: 0, y: 0, z: 0 }, { el: "C", x: 2, y: 0, z: 0 }, ...[0, 1].flatMap((e) => [0, 1, 2].map((k) => ({ el: "H", x: e ? 2.36 : -0.36, y: 1.03 * Math.cos((k * 2 * Math.PI) / 3), z: 1.03 * Math.sin((k * 2 * Math.PI) / 3) })))], [{ a1: 0, a2: 1 }, ...[2, 3, 4].map((a2) => ({ a1: 0, a2 })), ...[5, 6, 7].map((a2) => ({ a1: 1, a2 }))]);
    expect([r.decided, r.misread, r.orders]).toEqual([true, [], [1, 1, 1, 1, 1, 1, 1]]);
  });

  it("with nothing known to be missing (`bare` false), by shape and lengths alone", () => {
    const m = round("C", [["C", 1.52], ["O", 1.42], ["O", 1.42]], "corners");
    expect(ordersFromGeometry(m.atoms, m.bonds, { hydrogens: false, bare: false }).orders).toEqual([1, 1, 1]);
  });
});

describe("the CCD's components, their atoms moved out of their places", () => {
  const component = (id: string) => {
    const c = readComponent(readFileSync(new URL(`./testdata/ccd/${id}.cif`, import.meta.url), "utf8"))!;
    const heavy = c.atoms.filter((a) => a.element !== "H");
    const at = new Map(heavy.map((a, i) => [a.name, i]));
    const kept = c.bonds.filter((b) => at.has(b.a) && at.has(b.b));
    return { at, atoms: heavy.map((a): GeoAtom => ({ el: a.element, ...a.at! })), bonds: kept.map((b) => ({ a1: at.get(b.a)!, a2: at.get(b.b)! })), orders: kept.map((b) => b.order) };
  };
  type Component = ReturnType<typeof component>;
  /** Each atom moved by so much, each a way of its own, the same each run. */
  const moved = (atoms: GeoAtom[], by: number, run: number) =>
    atoms.map((a, i) => { const [t, z] = [2.399963 * (i * 7 + run * 13 + 1), ((i * 37 + run * 53) % 100) / 50 - 0.99]; const s = Math.sqrt(1 - z * z); return { ...a, x: a.x + by * s * Math.cos(t), y: a.y + by * s * Math.sin(t), z: a.z + by * z }; });
  const orderAt = (c: Component, orders: readonly (number | null)[], p: string, q: string) => orders[c.bonds.findIndex((b) => (b.a1 === c.at.get(p) && b.a2 === c.at.get(q)) || (b.a1 === c.at.get(q) && b.a2 === c.at.get(p)))];

  it("in their own places, each order as the CCD gives it", () => {
    for (const id of ["ACT", "GLY", "ATP", "STI"]) {
      const c = component(id);
      const r = ordersFromGeometry(c.atoms, c.bonds);
      const sum = (orders: readonly (number | null)[]) => c.atoms.map((_, i) => c.bonds.reduce((n, b, k) => n + (b.a1 === i || b.a2 === i ? orders[k]! : 0), 0));
      expect([r.decided, r.misread, r.guessed], id).toEqual([true, [], []]);
      // (a ring's Kekule forms alike, and an acid's oxygens, a phosphate's)
      const alike = (s: number[]) => s.map((n, i) => (c.atoms[i].el === "O" ? 0 : n));
      expect(alike(sum(r.orders)), id).toEqual(alike(sum(c.orders)));
    }
  });

  it.each([0.1, 0.2, 0.3])("moved by %s A: every acid keeps one C=O, every phosphate one P=O, and the amide its C=O", (by) => {
    const groups: [string, string, string[], number[]][] = [
      ["ACT", "C", ["O", "OXT", "CH3"], [1, 2, 1]],
      ["GLY", "C", ["O", "OXT", "CA"], [1, 2, 1]],
      ["HEM", "CGA", ["O1A", "O2A", "CBA"], [1, 2, 1]],
      ["HEM", "CGD", ["O1D", "O2D", "CBD"], [1, 2, 1]],
      ["ATP", "PG", ["O1G", "O2G", "O3G", "O3B"], [1, 1, 2, 1]],
      ["ATP", "PB", ["O1B", "O2B", "O3B", "O3A"], [1, 2, 1, 1]],
    ];
    for (let run = 0; run < 20; run++) {
      const read = new Map(["ACT", "GLY", "HEM", "ATP", "STI"].map((id) => { const c = component(id); return [id, { c, orders: ordersFromGeometry(moved(c.atoms, by, run), c.bonds).orders }]; }));
      for (const [id, middle, round, want] of groups) {
        const { c, orders } = read.get(id)!;
        const got = round.map((x) => orderAt(c, orders, middle, x)!);
        const ends = want.lastIndexOf(2) + 1;
        expect([got.slice(0, ends).sort(), got.slice(ends)], `${id} ${middle} ${run}`).toEqual([want.slice(0, ends).sort(), want.slice(ends)]);
      }
      const sti = read.get("STI")!;
      expect([orderAt(sti.c, sti.orders, "C22", "O29"), orderAt(sti.c, sti.orders, "C22", "N21"), orderAt(sti.c, sti.orders, "C22", "C23")], `STI ${run}`).toEqual([2, 1, 1]);
    }
  });

  it("moved by 0.3 A, how many atoms have the double bonds the CCD gives them: no fewer than were counted", () => {
    // (an O's own left out, as an acid's two are alike; read by shape and lengths alone, 1,780 of the 2,450 are)
    let right = 0;
    let all = 0;
    for (const id of ["ACT", "GLY", "ATP", "HEM", "STI"]) {
      const c = component(id);
      const doubled = (orders: readonly (number | null)[]) => c.atoms.map((_, i) => c.bonds.reduce((n, b, k) => n + (b.a1 === i || b.a2 === i ? orders[k]! - 1 : 0), 0));
      const want = doubled(c.orders);
      for (let run = 0; run < 25; run++) doubled(ordersFromGeometry(moved(c.atoms, 0.3, run), c.bonds).orders).forEach((n, i) => { if (c.atoms[i].el === "O") return; all++; right += +(n === want[i]); });
    }
    expect(all).toBe(2450);
    expect(right).toBeGreaterThanOrEqual(1928);
  });

  /** How many double bonds each atom named has, and those bonds that go from the haem's ring to a group on it. */
  const RING = /^(N[ABCD]|C[1-4][ABCD]|CH[ABCD])$/;
  const ringRead = (c: Component, orders: readonly (number | null)[]) => {
    const names = [...c.at.keys()];
    const has = (n: string) => c.bonds.reduce((sum, b, k) => sum + (names[b.a1] === n || names[b.a2] === n ? orders[k]! - 1 : 0), 0);
    const out = c.bonds.flatMap((b, k) => { const [p, q] = [names[b.a1], names[b.a2]]; return RING.test(p) !== RING.test(q) && p !== "FE" && q !== "FE" && orders[k] !== 1 ? [`${p}-${q}`] : []; });
    return { ns: ["NA", "NB", "NC", "ND"].map(has), carbons: [...new Set(names.filter((n) => RING.test(n) && n[0] === "C").map(has))], out };
  };

  it("a haem in its own places is the CCD's: of its four N two across from each other have a double bond, and each carbon of its ring one", () => {
    const c = component("HEM");
    const r = ordersFromGeometry(c.atoms, c.bonds);
    expect(ringRead(c, r.orders)).toEqual({ ns: [1, 0, 1, 0], carbons: [1], out: [] });
    // (an acid's two O alike)
    const outer = (orders: readonly (number | null)[]) => c.bonds.flatMap((b, k) => { const [p, q] = [b.a1, b.a2].map((i) => [...c.at.keys()][i]); return (RING.test(p) && RING.test(q)) || q[0] === "O" ? [] : [`${p}-${q}:${orders[k]}`]; });
    expect(outer(r.orders)).toEqual(outer(c.orders));
    // (read beside its hydrogens, which are to say it, by shape and lengths alone)
    expect(ringRead(c, ordersFromGeometry(c.atoms, c.bonds, { hydrogens: false, bare: false }).orders).ns).toEqual([0, 0, 0, 0]);
  });

  it.each([0.05, 0.1])("a haem moved by %s A is a porphyrin still: none of its ring's double bonds goes to a methyl, a vinyl or a propionate", (by) => {
    const c = component("HEM");
    for (let run = 0; run < 30; run++) {
      const { orders, decided } = ordersFromGeometry(moved(c.atoms, by, run), c.bonds);
      const { ns, carbons, out } = ringRead(c, orders);
      expect([decided, carbons, out], `${run}`).toEqual([true, [1], []]);
      expect([[1, 0, 1, 0], [0, 1, 0, 1]], `${run}`).toContainEqual(ns);
    }
  });

  it("the two N of a haem with the double bonds are those whose bonds read the shorter", () => {
    const c = component("HEM");
    // (each of two N across from each other moved out toward its pyrrole by 0.05 A)
    const shorter = (pair: string[]) =>
      c.atoms.map((a, i) => {
        const p = pair.find((n) => c.at.get(n) === i)?.[1];
        if (!p) return a;
        const [u, v] = [c.atoms[c.at.get(`C1${p}`)!], c.atoms[c.at.get(`C4${p}`)!]];
        const [x, y, z] = [(u.x + v.x) / 2 - a.x, (u.y + v.y) / 2 - a.y, (u.z + v.z) / 2 - a.z];
        const k = 0.05 / Math.hypot(x, y, z);
        return { ...a, x: a.x + k * x, y: a.y + k * y, z: a.z + k * z };
      });
    for (const [pair, ns] of [[["NA", "NC"], [1, 0, 1, 0]], [["NB", "ND"], [0, 1, 0, 1]]] as const) expect(ringRead(c, ordersFromGeometry(shorter([...pair]), c.bonds).orders).ns).toEqual(ns);
  });

  it("a haem's vinyl with its two lengths the wrong way about is a vinyl; one with both long an ethyl; one bound elsewhere as well as its own length says", () => {
    const c = component("HEM");
    const placed = (first: number, second: number) => {
      const [ring, a, b] = ["C3C", "CAC", "CBC"].map((n) => c.atoms[c.at.get(n)!]);
      const on = (p: GeoAtom, from: GeoAtom, to: GeoAtom, far: number) => { const k = far / Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z); return { ...to, x: p.x + k * (to.x - from.x), y: p.y + k * (to.y - from.y), z: p.z + k * (to.z - from.z) }; };
      const near = on(ring, ring, a, first);
      const far = on(near, a, b, second);
      return c.atoms.map((x, i) => (i === c.at.get("CAC") ? near : i === c.at.get("CBC") ? far : x));
    };
    const read = (first: number, second: number, held?: ReadonlySet<number>) => { const { orders } = ordersFromGeometry(placed(first, second), c.bonds, held ? { held } : {}); return [orderAt(c, orders, "C3C", "CAC"), orderAt(c, orders, "CAC", "CBC")]; };
    expect(read(1.46, 1.33)).toEqual([1, 2]);
    expect(read(1.38, 1.47)).toEqual([1, 2]);
    expect(read(1.51, 1.53)).toEqual([1, 1]);
    // (a haem c's, on its protein's S: a CH(S)-CH3)
    expect(read(1.38, 1.49, new Set([c.at.get("CAC")!]))).toEqual([1, 1]);
  });

  it("a haem's propionate with one carbon far from its place: an acid on two CH2, and the bonds that rest on no length told", () => {
    const c = component("HEM");
    const [ca, cb] = [c.at.get("CAA")!, c.at.get("CBA")!];
    // (its CBA drawn in along its bond to CAA until that is 1.28 A long, as a C=C's; its bond to the acid's carbon is then 2 A and more)
    const [p, q, acid] = [c.atoms[ca], c.atoms[cb], c.atoms[c.at.get("CGA")!]];
    const away = Math.hypot(q.x - acid.x, q.y - acid.y, q.z - acid.z);
    const atoms = c.atoms.map((a, i) => (i === cb ? { ...a, x: p.x + ((q.x - acid.x) / away) * 1.28, y: p.y + ((q.y - acid.y) / away) * 1.28, z: p.z + ((q.z - acid.z) / away) * 1.28 } : a));
    const r = ordersFromGeometry(atoms, c.bonds);
    const names = [...c.at.keys()];
    const named = (ks: number[]) => ks.map((k) => [names[c.bonds[k].a1], names[c.bonds[k].a2]].sort().join("-"));
    expect(["CAA", "CGA"].map((x) => orderAt(c, r.orders, x, "CBA"))).toEqual([1, 1]);
    expect([orderAt(c, r.orders, "CGA", "O1A"), orderAt(c, r.orders, "CGA", "O2A")].sort()).toEqual([1, 2]);
    expect(named(r.misread)).toEqual(["CBA-CGA"]);
    expect(named(r.guessed)).toEqual(["CAA-CBA"]);
    // (and with its hydrogens' word nothing of it is asked)
    expect(ordersFromGeometry(atoms, c.bonds, { hydrogens: false, bare: false })).toMatchObject({ misread: [], guessed: [] });
  });
});
