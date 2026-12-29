import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { principalTurn } from "./align3d";
import { HIDDEN, LOOKED_FOR, TIP } from "./atomsApart";

type P = [number, number, number];
const scaled = (p: P, k: number): P => [p[0] * k, p[1] * k, p[2] * k];
const round = (r: number, degrees: number, z: number): P => [r * Math.cos((degrees * Math.PI) / 180), r * Math.sin((degrees * Math.PI) / 180), z];
const thirds = [0, 120, 240];

// Ideal geometries, worked out here: bonds of usual lengths at the angles of the solid each stands on.
const CORNERS: P[] = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map((p) => scaled(p as P, 1 / Math.sqrt(3)));
const SIX: P[] = [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]];
const golden = (1 + Math.sqrt(5)) / 2;
const signs = (p: P): P[] => [0, 1, 2].reduce<P[]>((all, i) => (p[i] === 0 ? all : all.flatMap((q) => [q, q.map((v, k) => (k === i ? -v : v)) as P])), [p]);
const cycled = ([x, y, z]: P): P[] => [[x, y, z], [z, x, y], [y, z, x]];

const methane: P[] = [[0, 0, 0], ...CORNERS.map((p) => scaled(p, 1.09))];
const neopentane: P[] = [[0, 0, 0], ...CORNERS.map((p) => scaled(p, 1.53)),
  ...CORNERS.flatMap((p) => CORNERS.filter((q) => q !== p).map((q): P => [1.53 * p[0] - 1.09 * q[0], 1.53 * p[1] - 1.09 * q[1], 1.53 * p[2] - 1.09 * q[2]]))];
/** Adamantane: its CH on a tetrahedron's corners, its CH2 on an octahedron's, each with its H. */
const adamantane: P[] = [
  ...CORNERS.map((p) => scaled(p, 1.53)),
  ...SIX.map((p) => scaled(p, (2 * 1.53) / Math.sqrt(3))),
  ...CORNERS.map((p) => scaled(p, 2.62)),
  ...SIX.flatMap((p, i) => {
    // (the CH2's two H, in the plane across that of its two C-C bonds: those lie to the corners on its side)
    const [a, b] = CORNERS.filter((q) => q[0] * p[0] + q[1] * p[1] + q[2] * p[2] > 0);
    const over = new THREE.Vector3(a[0] - b[0], a[1] - b[1], a[2] - b[2]).normalize().cross(new THREE.Vector3(...SIX[i]));
    return [1, -1].map((s): P => {
      const h = new THREE.Vector3(...p).multiplyScalar(1.767 + 1.09 / Math.sqrt(3)).addScaledVector(over, s * 1.09 * Math.sqrt(2 / 3));
      return [h.x, h.y, h.z];
    });
  }),
];
const cubane: P[] = [...signs([1, 1, 1]).map((p) => scaled(p, 0.785)), ...signs([1, 1, 1]).map((p) => scaled(p, 1.414))];
const sulfurHexafluoride: P[] = [[0, 0, 0], ...SIX.map((p) => scaled(p, 1.56))];
const hexacyanide: P[] = [[0, 0, 0], ...SIX.map((p) => scaled(p, 1.94)), ...SIX.map((p) => scaled(p, 3.09))];
const phosphorus: P[] = CORNERS.map((p) => scaled(p, 1.353));
const c60: P[] = ([[0, 1, 3 * golden], [1, 2 + golden, 2 * golden], [golden, 2, 2 * golden + 1]] as P[]).flatMap(signs).flatMap(cycled).map((p) => scaled(p, 0.72));
const twenty: P[] = [...signs([1, 1, 1]), ...signs([0, 1 / golden, golden]).flatMap(cycled)];
const dodecahedrane: P[] = [...twenty.map((p) => scaled(p, 1.246)), ...twenty.map((p) => scaled(p, 1.875))];

const ferrocene: P[] = [[0, 0, 0], ...[1.21, 2.29].flatMap((r) => [1.65, -1.65].flatMap((z) => [0, 72, 144, 216, 288].map((a) => round(r, a, z))))];
const ethane = (twist: number): P[] => [[0, 0, 0.765], [0, 0, -0.765], ...thirds.map((a) => round(1.028, a, 1.128)), ...thirds.map((a) => round(1.028, a + twist, -1.128))];
const allene: P[] = [[0, 0, 0], [0, 0, 1.31], [0, 0, -1.31], [0.93, 0, 1.87], [-0.93, 0, 1.87], [0, 0.93, -1.87], [0, -0.93, -1.87]];
const pentafluoride: P[] = [[0, 0, 0], [0, 0, 1.58], [0, 0, -1.58], ...thirds.map((a) => round(1.53, a, 0))];
const sixth = [0, 1, 2, 3, 4, 5];
const chair: P[] = [
  ...sixth.map((i) => round(1.445, 60 * i, i % 2 ? -0.255 : 0.255)),
  ...sixth.flatMap((i) => [round(1.445, 60 * i, i % 2 ? -1.345 : 1.345), round(2.473, 60 * i, i % 2 ? 0.108 : -0.108)]),
];
const chloroform: P[] = [[0, 0, 0], [0, 0, 1.09], ...thirds.map((a) => round(1.67, a, -0.58))];
const cyclopropane: P[] = [...thirds.map((a) => round(0.87, a, 0)), ...thirds.flatMap((a) => [round(1.45, a, 0.92), round(1.45, a, -0.92)])];
const benzene: P[] = [1.4, 2.49].flatMap((r) => sixth.map((i) => round(r, 60 * i, 0)));
const crown: P[] = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => round(2.34, 45 * i, i % 2 ? 0.49 : -0.49));

const alikeEveryWay = { methane, neopentane, adamantane, cubane, sulfurHexafluoride, hexacyanide, phosphorus, c60, dodecahedrane };
const aboutAnAxis = { ferrocene, staggered: ethane(60), eclipsed: ethane(0), allene, pentafluoride };
const acrossAPlane = { chair, chloroform, cyclopropane };

/** The points as first seen: x across the page, y up it, z towards the viewer. */
function seen(points: readonly P[]): THREE.Vector3[] {
  const q = new THREE.Quaternion(...principalTurn(points.flat())!);
  const c = [0, 1, 2].map((k) => points.reduce((s, p) => s + p[k], 0) / points.length);
  return points.map((p) => new THREE.Vector3(p[0] - c[0], p[1] - c[1], p[2] - c[2]).applyQuaternion(q));
}
/** How far apart the two atoms seen nearest each other are. */
const nearest = (at: THREE.Vector3[]) => Math.min(...at.flatMap((p, i) => at.slice(0, i).map((q) => Math.hypot(p.x - q.x, p.y - q.y))));
/** Numbers from 0 to 1, the same each run. */
const numbers = (from: number) => () => (from = (from * 48271) % 2147483647) / 2147483647;

describe("a symmetric molecule first seen", () => {
  it.each(Object.entries({ ...alikeEveryWay, ...aboutAnAxis, ...acrossAPlane }))("%s: no atom of it hides another", (_, points) => {
    expect(nearest(seen(points))).toBeGreaterThan(HIDDEN);
  });

  it.each(Object.entries({ ...alikeEveryWay, ...aboutAnAxis, ...acrossAPlane }))("%s: seen the same way whatever noise its coordinates carry and however its file has it turned", (_, points) => {
    const next = numbers(4711);
    const first = seen(points);
    for (let k = 0; k < 12; k++) {
      const by = new THREE.Quaternion(next() - 0.5, next() - 0.5, next() - 0.5, next() - 0.5).normalize();
      const other = seen(points.map((p) => new THREE.Vector3(...p).add(new THREE.Vector3(next() - 0.5, next() - 0.5, next() - 0.5).multiplyScalar(2e-3)).applyQuaternion(by).toArray() as P));
      other.forEach((v, i) => expect(v.distanceTo(first[i]), `atom ${i}`).toBeLessThan(0.05));
    }
  });

  it.each(Object.entries(alikeEveryWay))("%s: the atoms' numbering chooses only between equal views, one the other or its mirror image", (_, points) => {
    const next = numbers(99);
    const first = seen(points);
    for (let k = 0; k < 6; k++) {
      const other = seen(points.map((p) => [next(), p] as const).sort((a, b) => a[0] - b[0]).map(([, p]) => p));
      const off = (way: 1 | -1) => Math.max(...other.map((v) => Math.min(...first.map((w) => Math.hypot(way * v.x - w.x, v.y - w.y, v.z - w.z)))));
      expect(Math.min(off(1), off(-1))).toBeLessThan(0.02);
    }
  });

  it("stands on its axis of highest order, its broader end below, a little from above: methane on three H, SF6 with an S-F bond up, a cube on a face", () => {
    const lean = Math.cos((TIP * Math.PI) / 180);
    const up = (at: THREE.Vector3[]) => at.map((v) => v.y).sort((a, b) => b - a);
    const h = up(seen(methane));
    expect(h[0]).toBeCloseTo(1.09 * lean, 3);
    expect(h[2]).toBeLessThan(0);
    const f = seen(sulfurHexafluoride);
    const top = f.reduce((a, b) => (b.y > a.y ? b : a));
    expect(top.y).toBeCloseTo(1.56 * lean, 3);
    expect(top.x).toBeCloseTo(0, 3);
    expect(top.z).toBeGreaterThan(0);
    // (the cube's four upright edges: each corner's partner straight below it)
    const c = seen(cubane).slice(0, 8);
    expect(c.filter((v) => c.some((w) => Math.abs(v.x - w.x) < 1e-3 && Math.abs(v.y - w.y - 1.57 * lean) < 1e-3))).toHaveLength(4);
  });

  it("has its broader end below whichever atom is numbered first, and of equal views takes that with the lowest-numbered atoms on top and nearest", () => {
    // (adamantane with the three CH2 opposite a CH numbered first: farthest along its axis the other way up, the one CH below)
    const opposite = [5, 7, 9];
    const at = seen([...opposite.map((i) => adamantane[i]), ...adamantane.filter((_, i) => !opposite.includes(i))]);
    expect(at.reduce((s, v) => s + v.y ** 3, 0)).toBeGreaterThan(1);
    // (SF6's first F on top, and its next off the axis the nearest of the four round it - then with the last numbered first)
    for (const f of [sulfurHexafluoride, [...sulfurHexafluoride].reverse()]) {
      const [first, , ...round] = seen(f.filter((p) => p[0] || p[1] || p[2]).concat([[0, 0, 0]])).slice(0, 6);
      expect(first.y).toBeGreaterThan(1.5);
      expect(Math.max(...round.map((v) => v.z))).toBeCloseTo(round[0].z, 2);
    }
  });

  it("leaves one in whose view along its axes nothing is hidden: benzene and a crown of eight face-on, a linear one side-on", () => {
    for (const v of seen(benzene)) expect(Math.abs(v.z)).toBeLessThan(1e-6);
    for (const v of seen(crown)) expect(Math.abs(v.z)).toBeCloseTo(0.49, 6);
    for (const v of seen([[0, 0, -1.066], [0, 0, 0], [0, 0, 1.153]])) expect(Math.hypot(v.y, v.z)).toBeLessThan(1e-6);
  });

  it("keeps the longest extent across, its right end the nearer; a flat one facing where that shows its atoms, a chair stood up", () => {
    const [, a, b] = seen(pentafluoride);
    expect(Math.abs(a.x - b.x)).toBeCloseTo(3.16 * Math.cos((TIP * Math.PI) / 180), 3);
    expect(Math.abs(a.y - b.y)).toBeLessThan(1e-3);
    expect((a.x - b.x) * (a.z - b.z)).toBeGreaterThan(0);
    const high = (at: THREE.Vector3[]) => Math.max(...at.map((v) => v.y)) - Math.min(...at.map((v) => v.y));
    // (cyclopropane's ring as high as wide, less the tip; the chair's a strip)
    expect(high(seen(cyclopropane).slice(0, 3))).toBeGreaterThan(1.2);
    expect(high(seen(chair).slice(0, 6))).toBeLessThan(1.4);
  });

  it("leaves one alike by chance as it was, across a plane or every way, and one of more atoms than are looked for", () => {
    // (two pairs straight over one another and a wider pair across them, one spread both ways: no axis of order three or more)
    const chance: P[] = [[2, 0, 0.55], [2, 0, -0.55], [-2, 0, 0.55], [-2, 0, -0.55], [0, 2 * Math.SQRT2, 0], [0, -2 * Math.SQRT2, 0]];
    expect(nearest(seen(chance))).toBeLessThan(HIDDEN);
    // (pairs along three lines, of unlike lengths and one spread, 2 x 9 each way: no axis of order three - the first at the right, as before)
    const every = ([[3, 0, 0], [0, 2.4, 0], [0, 1.8, 0], [0, 0, 2.7], [0, 0, Math.sqrt(1.71)]] as P[]).flatMap((p) => [p, scaled(p, -1)]);
    const [one] = seen(every);
    expect(one.x).toBeCloseTo(3, 6);
    const next = numbers(5);
    const many: P[] = Array.from({ length: 11 }, () => [next() * 6, next() * 6, next() * 6] as P).flatMap((p) => signs([1, 1, 1]).filter((s) => s[0] * s[1] * s[2] > 0).flatMap((s) => cycled([p[0] * s[0], p[1] * s[1], p[2] * s[2]])));
    expect(many.length).toBeGreaterThan(LOOKED_FOR);
    // (as before: the lowest-numbered atom at the right, none turned)
    const [first] = seen(many);
    expect(Math.hypot(first.y, first.z)).toBeLessThan(1e-3);
  });
});
