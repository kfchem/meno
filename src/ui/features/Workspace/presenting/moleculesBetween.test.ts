import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import type { Molecule3D, Turn3D } from "../store/types";
import { frameOf, solidOf } from "../utils/molecule3d";
import { onItsWay, wayBetween, type OnItsWay, type Shown3D } from "./moleculesBetween";

/** Hydrogen peroxide, its hydrogens at `deg` from each other about the bond between the oxygens; a mark on one of them, so that it lies one way only. */
const peroxide = (id: number, deg: number, more: Partial<Molecule3D> = {}, order: readonly number[] = [0, 1, 2, 3]): Molecule3D => {
  const t = (deg * Math.PI) / 180;
  const atoms = [
    { el: "O", x: 0, y: 0, z: 0 },
    { el: "O", x: 1.47, y: 0, z: 0 },
    { el: "H", x: -0.17, y: 0.95, z: 0 },
    { el: "H", x: 1.64, y: 0.95 * Math.cos(t), z: 0.95 * Math.sin(t), isotope: 2 },
  ];
  const bonds = [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }, { a1: 1, a2: 3, order: 1 }];
  return { id, at: { x: 0, y: 0 }, atoms: order.map((i) => atoms[i]), bonds: bonds.map((b) => ({ ...b, a1: order.indexOf(b.a1), a2: order.indexOf(b.a2) })), ...more } as unknown as Molecule3D;
};
const placesOf = ({ m, frame }: Shown3D) => {
  const solid = solidOf(m, STYLE_3D);
  return solid.frames[frameOf(solid, frame)];
};
/** Where each atom of the one of the two is seen: gone as far as it is, turned, sized and put where it is. */
const seen = (own: Shown3D, w: OnItsWay) => {
  const p = placesOf(own);
  return own.m.atoms.map((_, i) => {
    const at = [0, 1, 2].map((d) => p[3 * i + d] + (w.places[3 * i + d] - p[3 * i + d]) * w.off);
    return new THREE.Vector3(...(at as [number, number, number])).applyQuaternion(w.turn).multiplyScalar(w.size).add(new THREE.Vector3(w.at.x, w.at.y, w.at.z));
  });
};
const TURN_A: Turn3D = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
const TURN_B: Turn3D = [0.5, 0.5, 0.5, 0.5];

const A: Shown3D = { m: peroxide(1, 110, { at: { x: 10, y: 5 } } as Partial<Molecule3D>), turn: TURN_A };
const ORDER = [3, 1, 0, 2];
const B: Shown3D = { m: peroxide(2, 170, { at: { x: 90, y: -20 }, magnified: 2, look: "secondary" } as Partial<Molecule3D>, ORDER), turn: TURN_B };

describe("a molecule in 3D on its way to another of its compound", () => {
  const ways = wayBetween(A, B, STYLE_3D)!;
  const at = (u: number) => [seen(A, onItsWay(ways, 0, u)), seen(B, onItsWay(ways, 1, u))] as const;
  /** The same atom of the other. */
  const other = (i: number) => ORDER.indexOf(i);

  it("is the one as it lies at the beginning, the other as it lies at the end", () => {
    const [w, v] = [onItsWay(ways, 0, 0), onItsWay(ways, 1, 1)];
    expect(w).toMatchObject({ off: 0, size: 1, fill: 0 });
    expect([w.at.x, w.at.y]).toEqual([10, 5]);
    expect(w.turn.toArray()).toEqual(TURN_A);
    expect(v).toMatchObject({ off: 0, size: 2, fill: 1 });
    expect([v.at.x, v.at.y]).toEqual([90, -20]);
    expect(v.turn.toArray()).toEqual(TURN_B);
  });

  it("is seen in the one place by both all the way, atom by atom", () => {
    for (const u of [0, 0.25, 0.5, 0.75, 1]) {
      const [a, b] = at(u);
      a.forEach((p, i) => expect(p.distanceTo(b[other(i)])).toBeLessThan(1e-3));
    }
  });

  it("goes half of it by half way: its place, its size and its look", () => {
    const w = onItsWay(ways, 0, 0.5);
    expect([w.at.x, w.at.y]).toEqual([50, -7.5]);
    expect(w.size).toBeCloseTo(Math.SQRT2, 10);
    expect(w.fill).toBe(0.5);
    expect(w.off).toBe(0.5);
    // (as far turned from the one as from the other)
    const [p, q] = [onItsWay(ways, 0, 0).turn, onItsWay(ways, 0, 1).turn];
    expect(w.turn.angleTo(p)).toBeCloseTo(w.turn.angleTo(q), 6);
  });

  it("keeps the shape of a copy that is only turned: every distance in it, all the way", () => {
    const copy: Shown3D = { m: { ...A.m, id: 3, at: { x: 0, y: 0 } }, turn: TURN_B };
    const w = wayBetween(A, copy, STYLE_3D)!;
    const [start, half] = [0, 0.5].map((u) => seen(A, onItsWay(w, 0, u)));
    for (const [i, j] of [[0, 1], [0, 2], [1, 3], [2, 3]]) expect(half[i].distanceTo(half[j])).toBeCloseTo(start[i].distanceTo(start[j]), 4);
  });

  it("goes by the frame each shows", () => {
    const flat = (m: Molecule3D) => m.atoms.flatMap((a) => [a.x, a.y, a.z]);
    const two = { ...A.m, id: 4, frames: [flat(peroxide(0, 170))] } as Molecule3D;
    const w = wayBetween({ m: two, frame: 1 }, { m: two, frame: 0 }, STYLE_3D)!;
    const p = seen({ m: two, frame: 1 }, onItsWay(w, 0, 0));
    expect(p[2].distanceTo(p[3])).toBeCloseTo(seen({ m: two, frame: 1 }, onItsWay(w, 1, 0))[2].distanceTo(p[3]), 3);
    expect(w[0].places).not.toEqual(solidOf(two, STYLE_3D).frames[1]);
  });

  it("goes from the middle of the one slide to that of the next", () => {
    const w = wayBetween(A, B, STYLE_3D, [{ x: 10, y: 0 }, { x: 100, y: 0 }])!;
    expect([w[0].at[0].x, w[0].at[1].x]).toEqual([0, -10]);
  });

  it("is no way at all to another compound", () => {
    const water = { ...A.m, id: 5, atoms: A.m.atoms.slice(0, 3), bonds: A.m.bonds.slice(1, 2) } as Molecule3D;
    expect(wayBetween(A, { m: water }, STYLE_3D)).toBeNull();
  });
});
