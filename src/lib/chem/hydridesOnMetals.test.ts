import { describe, expect, it } from "vitest";
import { hydrogensByShape } from "./hydrogensByShape";
import { lengthOf } from "./placeHydrogens";

type P = { x: number; y: number; z: number };
const RADIANS = Math.PI / 180;
/** A point `r` from the origin, along x, y, z. */
const along = (x: number, y: number, z: number, r: number): P => {
  const s = r / Math.hypot(x, y, z);
  return { x: x * s, y: y * s, z: z * s };
};
const size = (a: P) => Math.hypot(a.x, a.y, a.z);
const deg = (a: P, b: P) => Math.acos((a.x * b.x + a.y * b.y + a.z * b.z) / (size(a) * size(b))) / RADIANS;
const apart = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

type At = P & { el: string };
/** The hydrides `count` of a metal at the origin with `on` bonded to it and `far` about it. */
function hydrides(metal: string, on: At[], count: number, far: At[] = []): P[] {
  const atoms = [{ el: metal, x: 0, y: 0, z: 0 }, ...on, ...far];
  const bonds = on.map((_, i) => ({ a1: 0, a2: i + 1, order: 1 }));
  return hydrogensByShape(atoms, bonds, atoms.map((_, i) => (i ? 0 : count)));
}
/** Carbon monoxides on a metal at the origin, their carbons at `cs`. */
const carbonyls = (cs: P[]) => ({ on: cs.map((c) => ({ el: "C", ...c })), far: cs.map((c) => ({ el: "O", ...along(c.x, c.y, c.z, size(c) + 1.14) })) });
/** A ring of five carbons on a metal at the origin, its middle 2.21 away along `n`, one of its sides along z. */
function ring(n: P): At[] {
  const w = { x: n.y, y: -n.x, z: 0 };
  return [0, 72, 144, 216, 288].map((t) => {
    const [c, s] = [1.2 * Math.cos(t * RADIANS), 1.2 * Math.sin(t * RADIANS)];
    return { el: "C", x: 2.21 * n.x + s * w.x, y: 2.21 * n.y + s * w.y, z: c };
  });
}
/** The two rings of a bent metallocene, their middles 130 degrees apart, open towards x. */
const bent = [...ring(along(-Math.cos(65 * RADIANS), Math.sin(65 * RADIANS), 0, 1)), ...ring(along(-Math.cos(65 * RADIANS), -Math.sin(65 * RADIANS), 0, 1))];

describe("a metal's hydrides, where its other atoms leave room", () => {
  it("are as long as the two radii together, near those measured: 1.4 to 1.9 on a d-block metal, 1.71 on tin, 1.6 on aluminium", () => {
    // (measured, between the nuclei: each within 0.15)
    for (const [el, measured] of [["Mn", 1.6], ["Co", 1.56], ["Mo", 1.69], ["Ta", 1.77], ["Re", 1.68], ["Os", 1.66], ["Sn", 1.71], ["Zn", 1.52], ["Al", 1.6]] as const) {
      expect(Math.abs(lengthOf(el, "tetrahedral") - measured), el).toBeLessThan(0.15);
    }
  });

  it("puts HCo(CO)4's on the axis, across from a carbonyl, the three others leaning to it", () => {
    const cs = [along(0, 0, 1, 1.76), ...[0, 120, 240].map((t) => along(Math.sin(99.7 * RADIANS) * Math.cos(t * RADIANS), Math.sin(99.7 * RADIANS) * Math.sin(t * RADIANS), Math.cos(99.7 * RADIANS), 1.82))];
    const { on, far } = carbonyls(cs);
    const [h] = hydrides("Co", on, 1, far);
    expect(deg(h, cs[0])).toBeGreaterThan(179);
    for (const c of cs.slice(1)) expect(deg(h, c)).toBeCloseTo(80.3, 0);
  });

  it("puts HMn(CO)5's on the octahedron's open place, and a square plane's on its fourth", () => {
    const cs = [along(0, 0, 1, 1.84), along(1, 0, 0, 1.85), along(-1, 0, 0, 1.85), along(0, 1, 0, 1.85), along(0, -1, 0, 1.85)];
    const { on, far } = carbonyls(cs);
    expect(deg(hydrides("Mn", on, 1, far)[0], cs[0])).toBeGreaterThan(179);
    const cl = { el: "Cl", ...along(0, 0, 1, 2.4) };
    const [h] = hydrides("Pt", [cl, { el: "P", ...along(1, 0, 0, 2.3) }, { el: "P", ...along(-1, 0, 0, 2.3) }], 1);
    expect(deg(h, cl)).toBeGreaterThan(179);
  });

  it("puts a zirconocene's between its two rings, beside its chloride", () => {
    const cl = { el: "Cl", ...along(Math.cos(47.5 * RADIANS), 0, Math.sin(47.5 * RADIANS), 2.45) };
    const [h] = hydrides("Zr", [cl, ...bent], 1);
    expect(Math.abs(h.y)).toBeLessThan(0.02);
    expect(deg(h, cl)).toBeGreaterThan(75);
    expect(deg(h, cl)).toBeLessThan(110);
    for (const c of bent) expect(apart(h, c)).toBeGreaterThan(2.1);
  });

  it("puts several as far apart as they can stand: a line, a tetrahedron, an octahedron, nine on rhenium 1.8 apart or more", () => {
    const angles = (hs: P[]) => hs.flatMap((h, i) => hs.slice(i + 1).map((k) => Math.round(deg(h, k)))).sort((a, b) => a - b);
    expect(angles(hydrides("Zn", [], 2))).toEqual([180]);
    for (const a of angles(hydrides("Al", [], 4))) expect(Math.abs(a - 109.5)).toBeLessThan(1);
    expect(angles(hydrides("Fe", [], 6))).toEqual([...Array(12).fill(90), 180, 180, 180]);
    const nine = hydrides("Re", [], 9);
    expect(nine).toHaveLength(9);
    for (const [i, h] of nine.entries()) for (const k of nine.slice(i + 1)) expect(apart(h, k)).toBeGreaterThan(1.8);
  });
});

describe("an allyl's and a diene's CH2 on a metal", () => {
  /** What each hydrogen is from the metal at the origin, and how far it stands from its ligand's plane, away from the metal (+) or to it (-). */
  const measured = (cs: P[], metal: string, m: P, counts: number[]) => {
    const atoms = [...cs.map((c) => ({ el: "C", ...c })), { el: metal, ...m }];
    const bonds = [...cs.slice(1).map((_, i) => ({ a1: i, a2: i + 1, order: i % 2 ? 1 : 2 })), ...cs.map((_, i) => ({ a1: i, a2: cs.length, order: 1 }))];
    return hydrogensByShape(atoms, bonds, [...counts, 0]).map((h) => {
      const [c, next] = [cs[h.on], cs[h.on ? h.on - 1 : 1]];
      return { on: h.on, metal: apart(h, m), up: h.z, across: apart(h, cs[h.on ? 0 : cs.length - 1]), carbon: apart(h, c), angle: deg({ x: h.x - c.x, y: h.y - c.y, z: h.z - c.z }, { x: next.x - c.x, y: next.y - c.y, z: next.z - c.z }) };
    });
  };
  /** Flat in z = 0, the metal under it, its distances to an end and a middle carbon those of its class. */
  const allyl = [{ x: -1.212, y: -0.7, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 1.212, y: -0.7, z: 0 }];
  const diene = [{ x: -1.376, y: -1.254, z: 0 }, { x: -0.71, y: 0, z: 0 }, { x: 0.71, y: 0, z: 0 }, { x: 1.376, y: -1.254, z: 0 }];
  it.each([
    ["an allyl on palladium", allyl, "Pd", { x: 0, y: -1.369, z: -1.605 }, [2, 1, 2], 2.12],
    ["a butadiene on rhodium", diene, "Rh", { x: 0, y: -1.119, z: -1.66 }, [2, 1, 1, 2], 2.12],
  ] as const)("%s: its anti hydrogens bend away from it, its syn ones a little to it, none of them near it", (_, cs, metal, m, counts, to) => {
    expect(apart(cs[0], m)).toBeCloseTo(to, 1);
    const hs = measured([...cs], metal, m, [...counts]);
    for (const h of hs) expect(h.metal).toBeGreaterThan(2.4);
    for (const end of [0, cs.length - 1]) {
      // (anti: the one turned in, nearer the ligand's other end)
      const [anti, syn] = hs.filter((h) => h.on === end).sort((a, b) => a.across - b.across);
      expect(anti.up / 1.08).toBeGreaterThan(Math.sin(15 * RADIANS));
      expect(anti.up / 1.08).toBeLessThan(Math.sin(35 * RADIANS));
      expect(syn.up).toBeLessThan(0);
      expect(syn.up / 1.08).toBeGreaterThan(-Math.sin(15 * RADIANS));
      for (const h of [anti, syn]) {
        expect(h.carbon).toBeCloseTo(1.08, 2);
        expect(Math.abs(h.angle - 120)).toBeLessThan(4);
      }
    }
  });
});
