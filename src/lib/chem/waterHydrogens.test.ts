import { describe, expect, it } from "vitest";
import type { Biopolymer } from "./biopolymer";
import type { ChainMolecule } from "./chainHydrogens";
import type { Point } from "./placeHydrogens";
import { atomsOfWaters, waterHydrogens, waterHydrogensInTurns, watersSurvey } from "./waterHydrogens";

type Listed = [residue: string, seq: number, name: string, el: string, x: number, y: number, z: number, charge?: number];

/** An invented entry of these atoms, its bonds by the atoms' places in the list; `linked`, the residues a LINK record names - null, its LINK records are not known. */
function entry(list: Listed[], bonds: [number, number, number?][] = [], linked: number[] | null = []): ChainMolecule {
  const seqs = [...new Set(list.map((a) => a[1]))];
  const biopolymer: Biopolymer = {
    names: list.map((a) => a[2]),
    residueOf: list.map((a) => seqs.indexOf(a[1])),
    residues: seqs.map((seq) => ({ name: list.find((a) => a[1] === seq)![0], chain: "A", seq, iCode: "", standard: false, ...(linked?.includes(seq) ? { linked: true as const } : {}) })),
    structure: seqs.map(() => null),
    ...(linked ? { linksRead: true } : {}),
  } as unknown as Biopolymer;
  return { atoms: list.map(([, , , el, x, y, z, charge]) => ({ el, x, y, z, ...(charge ? { charge } : {}) })), bonds: bonds.map(([a1, a2, order = 1]) => ({ a1, a2, order })), biopolymer };
}
const water = (seq: number, x: number, y: number, z: number, name = "HOH"): Listed => [name, seq, "O", "O", x, y, z];

const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const angle = (a: Point, b: Point, c: Point) => {
  const [u, v] = [a, c].map((p) => ({ x: p.x - b.x, y: p.y - b.y, z: p.z - b.z }));
  return (Math.acos((u.x * v.x + u.y * v.y + u.z * v.z) / (Math.hypot(u.x, u.y, u.z) * Math.hypot(v.x, v.y, v.z))) * 180) / Math.PI;
};
/** The hydrogens of all the waters that can be given any, each water's two. */
function put(m: ChainMolecule) {
  const { bare } = watersSurvey(m);
  const placed = waterHydrogens(m, bare);
  for (let k = 0; k < placed.length; k += 2) {
    const [g, h] = [placed[k], placed[k + 1]];
    expect(g.on).toBe(h.on);
    const o = m.atoms[g.on];
    expect(apart(g, o)).toBeCloseTo(0.958, 6);
    expect(apart(h, o)).toBeCloseTo(0.958, 6);
    expect(angle(g, o, h)).toBeCloseTo(104.48, 4);
  }
  return placed;
}
/** The least angle between a water's hydrogens and the way to an atom. */
const towards = (m: ChainMolecule, hs: readonly (Point & { on: number })[], from: number, to: number) => Math.min(...hs.filter((h) => h.on === from).map((h) => angle(h, m.atoms[from], m.atoms[to])));

// Four corners of a tetrahedron, as the four about a water in ice, 2.76 A away.
const ICE = 2.76;
const corners = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map((c) => c.map((v) => (v * ICE) / Math.sqrt(3)) as [number, number, number]);

describe("the hydrogens of an entry's waters", () => {
  it("gives one alone the water molecule's own length and angle", () => {
    const m = entry([water(1, 3, -2, 5)]);
    expect(watersSurvey(m)).toEqual({ all: [0], bare: [0], near: [], onMetal: [], linked: [], linksKnown: true });
    const h = put(m);
    expect(h.map((x) => [x.on, x.name, x.isotope])).toEqual([[0, "H1", undefined], [0, "H2", undefined]]);
  });

  it("points them at two atoms with a lone pair, at a hydrogen bond's distance in ice", () => {
    // (two carbonyl oxygens of an invented ligand, a tetrahedron's angle apart: the hydrogens' own angle is 5 degrees less)
    const [p, q] = corners;
    const m = entry([water(1, 0, 0, 0), ["LIG", 2, "O1", "O", ...p], ["LIG", 3, "O1", "O", ...q]]);
    const h = put(m);
    expect(h).toHaveLength(2);
    for (const to of [1, 2]) expect(towards(m, h, 0, to)).toBeCloseTo((109.4712 - 104.48) / 2, 2);
  });

  it("in ice's four about one water: two of them given to, and no hydrogen in another's way", () => {
    const m = entry([water(1, 0, 0, 0), ...corners.map((c, k) => water(k + 2, ...c))]);
    const h = put(m);
    expect(h).toHaveLength(10);
    const straight = [1, 2, 3, 4].filter((to) => towards(m, h, 0, to) < 5);
    expect(straight).toHaveLength(2);
    // (one hydrogen between two oxygens, never two)
    for (const to of [1, 2, 3, 4]) expect(towards(m, h, 0, to) < 30 && towards(m, h, to, 0) < 30).toBe(false);
    for (const a of h) for (const b of h) if (a.on !== b.on) expect(apart(a, b)).toBeGreaterThan(2 - 1e-6);
  });

  it("points one at the only such atom, and the other out of the way of what is near", () => {
    // (a methyl's carbon opposite: no hydrogen bond, and room kept from it)
    const m = entry([water(1, 0, 0, 0), ["LIG", 2, "O1", "O", 2.8, 0, 0], ["LIG", 3, "C1", "C", -1.2, 2.9, 0]]);
    const h = put(m);
    expect(towards(m, h, 0, 1)).toBeLessThan(1e-3);
    for (const x of h) expect(apart(x, m.atoms[2])).toBeGreaterThan(2.4);
  });

  it("points the other away from what is near, though all of it leaves room", () => {
    const m = entry([water(1, 0, 0, 0), ["LIG", 2, "O1", "O", 2.8, 0, 0], ["LIG", 3, "C1", "C", 0, 3.6, 0]]);
    const h = put(m);
    expect(towards(m, h, 0, 1)).toBeLessThan(1e-3);
    // (straight on the other side of its first hydrogen's bond from the carbon)
    expect(Math.min(...h.map((x) => x.y))).toBeCloseTo(-0.958 * Math.sin((104.48 * Math.PI) / 180), 6);
  });

  it("points at the nearer of two it cannot point at both of", () => {
    const m = entry([water(1, 0, 0, 0), ["LIG", 2, "O1", "O", -3.3, 0, 0], ["LIG", 3, "O1", "O", 2.7, 0, 0]]);
    const h = put(m);
    expect(towards(m, h, 0, 2)).toBeLessThan(1e-3);
    expect(towards(m, h, 0, 1)).toBeGreaterThan(30);
  });

  it("is turned all ways round where away from what is near there is no room", () => {
    // (three carbons about one: 2.13 A from one of them, at the best, with its hydrogens' middle straight away from all three)
    const m = entry([water(1, 0, 0, 0), ...[[0.9, -2.5, 1.4], [-2, 1.5, -0.6], [3, -0.2, -0.5]].map(([x, y, z], k): Listed => ["LIG", 2, `C${k + 1}`, "C", x, y, z])]);
    for (const x of put(m)) for (const c of m.atoms.slice(1)) expect(apart(x, c)).toBeGreaterThan(2.4 - 1e-6);
  });

  it("points at the nearest two of three it could point at two of", () => {
    // (two pairs a tetrahedron's angle apart, one oxygen in both)
    const m = entry([water(1, 0, 0, 0), ...[[-0.8, -3.2, 0], [2.8, 0, 0], [-0.8, 2.8, 0]].map(([x, y, z], k): Listed => ["LIG", k + 2, "O1", "O", x, y, z])]);
    const h = put(m);
    expect(towards(m, h, 0, 2)).toBeLessThan(2);
    expect(towards(m, h, 0, 3)).toBeLessThan(2);
    expect(towards(m, h, 0, 1)).toBeGreaterThan(90);
  });

  it("of the ways round with room, takes one nearly away from what is near", () => {
    const near = [[2.4, -1.1, -1.2], [-1.4, -1.2, -1.8], [0.6, -2.7, 0.7], [1.2, 1.7, 1.9]];
    const m = entry([water(1, 0, 0, 0), ...near.map(([x, y, z], k): Listed => ["LIG", k + 2, "C1", "C", x, y, z])]);
    const h = put(m);
    for (const x of h) for (const c of m.atoms.slice(1)) expect(apart(x, c)).toBeGreaterThan(2.4 - 1e-6);
    // (straight away from the four, the nearer the more, by the cube of how far each is)
    const away = near.reduce(([x, y, z], p) => { const r = Math.hypot(...p) ** 3; return [x - p[0] / r, y - p[1] / r, z - p[2] / r]; }, [0, 0, 0]);
    expect(angle({ x: h[0].x + h[1].x, y: h[0].y + h[1].y, z: h[0].z + h[1].z }, m.atoms[0], { x: away[0], y: away[1], z: away[2] })).toBeLessThan(35);
  });

  it("where no way has room, takes the one that is least in the way", () => {
    // (eight carbons all about it: straight away from them, a hydrogen 1.91 A from one)
    const m = entry([water(1, 0, 0, 0), ...[[-1.4, 1.9, 0.9], [-1.6, -2.5, -0.4], [2.8, 0.6, -0.1], [-0.3, -1.8, -2], [1.7, 2.2, -0.6], [-0.3, -1.6, 2], [-1.3, 1.9, -0.8], [0.3, -2.6, -0.8]].map(([x, y, z], k): Listed => ["LIG", k + 2, "C1", "C", x, y, z])]);
    for (const x of put(m)) for (const c of m.atoms.slice(1)) expect(apart(x, c)).toBeGreaterThan(2.25);
  });

  it("turns one anew that a later one's hydrogen came in the way of", () => {
    // (six about each other: each turned once, two of their hydrogens are 1.53 A apart)
    const m = entry([[0, 0, 0], [2, 2, 1.5], [1.2, 4, -0.1], [-2.1, 1.6, 1.7], [-0.8, 2.3, -0.2], [0.9, -0.2, -2.4]].map(([x, y, z], k) => water(k + 1, x, y, z)));
    const h = put(m);
    expect(h).toHaveLength(12);
    for (const p of h) for (const q of h) if (p.on !== q.on) expect(apart(p, q)).toBeGreaterThan(2 - 1e-6);
  });

  it("turns one anew again, once another near it is turned", () => {
    // (each turned anew once: in the first, a hydrogen 2.33 A from the carbon; in the second one is in the way until the third time)
    const few: [string, number, number, number][] = [["O", 0, 0, 0], ["O", -1.4, -3.1, -2.4], ["C", 1.5, 1, -3.3], ["O", -0.3, -0.8, -2.3]];
    const more: [string, number, number, number][] = [["C", -2.2, -3.5, 3.7], ["O", 0.7, 3.5, 3.5], ["O", 1.9, -0.3, 4.2], ["O", -3.3, -1.1, 3.7], ["O", -1, -2.2, 1.2], ["O", 3, 3.6, 2.4], ["O", 1.6, -2.7, 1.2], ["O", -0.7, 1.3, 3.7], ["O", -0.7, -1.2, 4.2]];
    for (const list of [few, more]) {
      const m = entry(list.map(([el, x, y, z], k): Listed => (el === "C" ? ["LIG", k + 1, "C1", "C", x, y, z] : water(k + 1, x, y, z))));
      const h = put(m);
      expect(h).toHaveLength(2 * (list.length - 1));
      for (const q of h) {
        for (const o of h) if (o.on !== q.on) expect(apart(o, q)).toBeGreaterThan(2 - 1e-6);
        for (const c of m.atoms) if (c.el === "C") expect(apart(c, q)).toBeGreaterThan(2.4 - 1e-6);
      }
    }
  });

  it("bends one past such an atom where straight at it there is no room, no further than a hydrogen bond is", () => {
    // (a carbon beside the way there: straight at the oxygen, a hydrogen 2.2 A from it)
    const m = entry([water(1, 0, 0, 0), ["LIG", 2, "O1", "O", 2.8, 0, 0], ["LIG", 3, "C1", "C", 1.6, 2.1, 0]]);
    const h = put(m);
    const bent = towards(m, h, 0, 1);
    expect(bent).toBeGreaterThan(5);
    expect(bent).toBeLessThanOrEqual(30 + 1e-6);
    for (const x of h) expect(apart(x, m.atoms[2])).toBeGreaterThan(2.4 - 1e-6);
  });

  it("bends one past the only side of the way there that has room, and keeps the hydrogen bond", () => {
    // (three carbons about it: bent to some sides, its first hydrogen has more in its way than any way looked at before; to others none, once it is turned)
    const m = entry([water(1, 0, 0, 0), ["LIG", 2, "O1", "O", -0.2, -1.6, 2.7], ...[[-1.1, -1, -2.4], [1.5, 2.1, -0.1], [-0.4, 1.3, 2.1]].map(([x, y, z], k): Listed => ["LIG", k + 3, "C1", "C", x, y, z])]);
    const h = put(m);
    expect(towards(m, h, 0, 1)).toBeLessThanOrEqual(30 + 1e-6);
    for (const x of h) for (const c of m.atoms.slice(2)) expect(apart(x, c)).toBeGreaterThan(2.4 - 1e-6);
  });

  it("does not point one at an atom further than a hydrogen bond reaches, nor at one with no lone pair for it", () => {
    const at = (el: string, charge?: number): Listed => ["LIG", 2, "X1", el, 2.9, 0, 0, charge];
    const ends = (m: ChainMolecule) => towards(m, put(m), 0, 1);
    expect(ends(entry([water(1, 0, 0, 0), at("O")]))).toBeLessThan(1e-3);
    expect(ends(entry([water(1, 0, 0, 0), at("Cl")]))).toBeLessThan(1e-3);
    for (const m of [
      entry([water(1, 0, 0, 0), ["LIG", 2, "O1", "O", 3.6, 0, 0]]),
      entry([water(1, 0, 0, 0), at("C")]),
      entry([water(1, 0, 0, 0), at("O", 1)]),
      entry([water(1, 0, 0, 0), at("Na", 1)]),
      // (a chlorine on carbon)
      entry([water(1, 0, 0, 0), at("Cl"), ["LIG", 2, "C1", "C", 4.6, 0.4, 0]], [[1, 2]]),
    ])
      expect(ends(m)).toBeGreaterThan(90);
  });

  it("tells a nitrogen with a lone pair by its neighbours, and by the side the pair is on", () => {
    // (a pyridine's: two neighbours at an angle, and a hydrogen in the ligand to know it has its own)
    const flat = (n: Listed[], bonds: [number, number][]) => entry([water(1, 0, 0, 0), ["LIG", 2, "N1", "N", 2.9, 0, 0], ...n], bonds);
    const pyridine: Listed[] = [["LIG", 2, "C1", "C", 3.57, 1.16, 0], ["LIG", 2, "C2", "C", 3.57, -1.16, 0], ["LIG", 2, "H1", "H", 3.0, 2.08, 0]];
    const to = (m: ChainMolecule) => towards(m, put(m), 0, 1);
    expect(to(flat(pyridine, [[1, 2], [1, 3], [2, 4]]))).toBeLessThan(1e-3);
    // (the same with no hydrogen anywhere in the ligand: not known to have none on the nitrogen)
    expect(to(flat(pyridine.slice(0, 2), [[1, 2], [1, 3]]))).toBeGreaterThan(20);
    // (from its ring's side: the pair is on the other)
    const turned = pyridine.map(([r, s, n, el, x, y, z]): Listed => [r, s, n, el, 5.8 - x, y, z]);
    expect(to(flat(turned, [[1, 2], [1, 3], [2, 4]]))).toBeGreaterThan(20);
    // (an amide's or a pyrrole's: three about it in a plane; an amine's: a pyramid, its pair to the water)
    const three = (lean: number): Listed[] => [0, 120, 240].map((t, k) => ["LIG", 2, `X${k}`, k ? "H" : "C", 2.9 + lean, 1.0 * Math.cos((t * Math.PI) / 180), 1.0 * Math.sin((t * Math.PI) / 180)]);
    expect(to(flat(three(0.4), [[1, 2], [1, 3], [1, 4]]))).toBeLessThan(1e-3);
    expect(to(flat(three(0.02), [[1, 2], [1, 3], [1, 4]]))).toBeGreaterThan(20);
    expect(to(flat(three(0.2), [[1, 2], [1, 3], [1, 4]]))).toBeGreaterThan(20);
    // (a nitrile's, straight on and from its side)
    const nitrile = (x: number, y: number): Listed[] => [["LIG", 2, "C1", "C", 3.3 + 1.16 * x, 1.16 * y, 0], ["LIG", 2, "C2", "C", 3.3 + 2.6 * x, 2.6 * y, 0], ["LIG", 2, "H1", "H", 3.3 + 3 * x, 3 * y, 1]];
    const at = (x: number, y: number) => entry([water(1, 0, 0, 0), ["LIG", 2, "N1", "N", 3.3, 0, 0], ...nitrile(x, y)], [[1, 2, 3], [2, 3], [3, 4]]);
    expect(to(at(1, 0))).toBeLessThan(1e-3);
    expect(to(at(0, 1))).toBeGreaterThan(30);
  });

  it("does not point one at a chain's nitrogen left without its hydrogen, beside a gap", () => {
    const alanine = (...more: Listed[]) => entry([water(1, 0, 0, 0), ["ALA", 2, "N", "N", 2.9, 0, 0], ["ALA", 2, "CA", "C", 4.1, 0.8, 0], ["ALA", 2, "HA", "H", 5.1, 0.4, 0], ...more], [[1, 2], [2, 3], ...more.map((_, k): [number, number] => [1, k + 4])]);
    const to = (m: ChainMolecule) => towards(m, put(m), 0, 1);
    expect(to(alanine())).toBeGreaterThan(30);
    // (a chain's start, its two hydrogens there and no charge: a lone pair)
    expect(to(alanine(["ALA", 2, "H", "H", 3.3, -0.47, 0.82], ["ALA", 2, "H2", "H", 3.3, -0.47, -0.82]))).toBeLessThan(30 + 1e-6);
  });

  it("keeps a lone pair to the metal a water is on: six about a magnesium", () => {
    const six = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((c, k) => water(k + 2, ...(c.map((v) => v * 2.07) as [number, number, number])));
    const m = entry([["MG", 1, "MG", "Mg", 0, 0, 0, 2], ...six], [1, 2, 3, 4, 5, 6].map((k) => [k, 0]));
    const survey = watersSurvey(m);
    expect([survey.bare.length, survey.onMetal, survey.near]).toEqual([6, [1, 2, 3, 4, 5, 6], []]);
    const h = put(m);
    expect(h).toHaveLength(12);
    for (const x of h) expect(angle(m.atoms[0], m.atoms[x.on], x)).toBeGreaterThanOrEqual(105 - 1e-6);
    for (const a of h) for (const b of h) if (a.on !== b.on) expect(apart(a, b)).toBeGreaterThan(2 - 1e-6);
    // (and bent past an oxygen that stands square to the metal, seen from the water)
    const square = entry([["ZN", 1, "ZN", "Zn", 0, 0, 0, 2], water(2, 2.1, 0, 0), ["LIG", 3, "O1", "O", 2.1, 2.8, 0]], [[1, 0]]);
    const its = put(square);
    for (const x of its) expect(angle(square.atoms[0], square.atoms[1], x)).toBeGreaterThanOrEqual(105 - 1e-6);
    expect(towards(square, its, 1, 2)).toBeLessThanOrEqual(30 + 1e-6);
    // (alone on one, its hydrogens' middle straight away from the metal, whatever else is near)
    const one = entry([["ZN", 1, "ZN", "Zn", 0, 0, 0, 2], water(2, 2.1, 0, 0), ["LIG", 3, "C1", "C", 4.5, 2.6, 0]], [[1, 0]]);
    for (const x of put(one)) expect(angle(one.atoms[0], one.atoms[1], x)).toBeCloseTo(180 - 104.48 / 2, 3);
  });

  it("leaves two nearer each other than both can be there, and one with its hydrogens as it is", () => {
    const m = entry([water(1, 0, 0, 0), water(2, 2.1, 0, 0), water(3, 10, 0, 0), water(4, 12.4, 0, 0), water(5, 20, 0, 0), ["HOH", 5, "H1", "H", 20.96, 0, 0]], [[4, 5]]);
    expect(watersSurvey(m)).toEqual({ all: [0, 1, 2, 3, 4], bare: [2, 3], near: [0, 1], onMetal: [], linked: [], linksKnown: true });
    expect(new Set(put(m).map((h) => h.on))).toEqual(new Set([2, 3]));
  });

  it("tells those a LINK record names, once: one on a metal too is on the metal", () => {
    const m = entry([["ZN", 1, "ZN", "Zn", 0, 0, 0, 2], water(2, 2.1, 0, 0), water(3, 9, 0, 0), water(4, 19, 0, 0)], [[1, 0]], [2, 3]);
    const { onMetal, linked, bare } = watersSurvey(m);
    expect([onMetal, linked, bare]).toEqual([[1], [2], [1, 2, 3]]);
  });

  it("tells those as near a metal as a bond to it is, where the entry's own links are not known", () => {
    // (zinc and oxygen: radii 1.18 and 0.63 A, so bonded up to 2.17 A apart; magnesium, 1.39, up to 2.42)
    const list: Listed[] = [["ZN", 1, "ZN", "Zn", 0, 0, 0, 2], water(2, 2.15, 0, 0), water(3, 0, 2.2, 0), ["MG", 4, "MG", "Mg", 20, 0, 0, 2], water(5, 20, 2.4, 0), water(6, 20, 0, 2.45), water(7, 40, 0, 0)];
    const of = (m: ChainMolecule) => watersSurvey(m);
    expect([of(entry(list, [[1, 0]])).onMetal, of(entry(list, [[1, 0]])).linksKnown]).toEqual([[1], true]);
    expect([of(entry(list, [[1, 0]], null)).onMetal, of(entry(list, [[1, 0]], null)).linksKnown]).toEqual([[1, 4], false]);
    // (and given hydrogens, that one keeps its lone pair to the metal, once)
    const m = entry(list, [[1, 0]], null);
    for (const h of put(m).filter((x) => x.on === 4 || x.on === 1)) expect(angle(m.atoms[h.on === 4 ? 3 : 0], m.atoms[h.on], h)).toBeCloseTo(180 - 104.48 / 2, 0);
  });

  it("gives a heavy water deuterium, by its names", () => {
    expect(put(entry([water(1, 0, 0, 0, "DOD")])).map((h) => [h.name, h.isotope])).toEqual([["D1", 2], ["D2", 2]]);
  });

  it("takes a water's hydrogens with it, listed in it or after all else", () => {
    const m = entry([water(1, 0, 0, 0), water(2, 9, 0, 0), ["HOH", 1, "H1", "H", 0.96, 0, 0], ["HOH", 7, "H1", "H", 9.96, 0, 0]], [[0, 2], [1, 3]]);
    expect(watersSurvey(m).all).toEqual([0, 1]);
    expect([...atomsOfWaters(m, [0])]).toEqual([0, 2]);
    expect([...atomsOfWaters(m, [1])]).toEqual([1, 3]);
  });

  it("goes through them in turns, one over at each water at the least, and says how many it has been through", () => {
    const m = entry([0, 20, 40, 60].map((x, k) => water(k + 1, x, 0, 0)));
    const { bare } = watersSurvey(m);
    const [each, none] = [waterHydrogensInTurns(m, bare, () => true), waterHydrogensInTurns(m, bare, () => false)];
    const said: number[] = [];
    let last = each.next();
    for (; !last.done; last = each.next()) said.push(last.value);
    expect([...new Set(said)]).toEqual([0, 1, 2, 3, 4]);
    // (never due: all at once, and the same)
    expect(none.next()).toEqual({ done: true, value: last.value });
    expect(last.value).toEqual(waterHydrogens(m, bare));
  });
});
