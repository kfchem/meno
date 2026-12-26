import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { laidOver, type Stood } from "./laidOver3d";

/** A molecule built atom by atom: each by the atom it is on, its distance, the angle at that to the next, and the dihedral on to the one after (degrees). */
type Row = [el: string, on?: number, far?: number, to?: number, angle?: number, on3?: number, dihedral?: number];
const rad = Math.PI / 180;
function built(rows: readonly Row[], orders: Record<string, number> = {}): Stood {
  const at: THREE.Vector3[] = [];
  const bonds: { a1: number; a2: number; order: number }[] = [];
  rows.forEach(([, i, r = 1.5, j, angle = 109.5, k, dihedral = 0], n) => {
    if (i === undefined) return void at.push(new THREE.Vector3());
    bonds.push({ a1: i, a2: n, order: orders[`${i}-${n}`] ?? 1 });
    if (j === undefined) return void at.push(at[i].clone().add(new THREE.Vector3(r, 0, 0)));
    const back = at[j].clone().sub(at[i]).normalize();
    const third = k === undefined ? new THREE.Vector3(0, 1, 0) : at[k].clone().sub(at[j]);
    const side = third.addScaledVector(back, -third.dot(back)).normalize();
    const turned = side.applyAxisAngle(back, -dihedral * rad);
    at.push(at[i].clone().addScaledVector(back, r * Math.cos(angle * rad)).addScaledVector(turned, r * Math.sin(angle * rad)));
  });
  return { atoms: rows.map(([el]) => ({ el, x: 0, y: 0, z: 0 })) as Stood["atoms"], bonds: bonds as Stood["bonds"], places: at.flatMap((p) => p.toArray()) };
}
const points = (m: Stood) => Array.from({ length: m.atoms.length }, (_, i) => new THREE.Vector3(m.places[3 * i], m.places[3 * i + 1], m.places[3 * i + 2]));
const withPoints = (m: Stood, p: readonly THREE.Vector3[]): Stood => ({ ...m, places: p.flatMap((v) => v.toArray()) });
const mirrored = (m: Stood) => withPoints(m, points(m).map((v) => new THREE.Vector3(-v.x, v.y, v.z)));
const turnedBy = (m: Stood, q: THREE.Quaternion) => withPoints(m, points(m).map((v) => v.applyQuaternion(q)));
/** The same molecule with its atoms in another order: the k-th of it is `order[k]` of `m`. */
const renumbered = (m: Stood, order: readonly number[]): Stood => {
  const p = points(m);
  return { atoms: order.map((i) => m.atoms[i]), bonds: m.bonds.map((b) => ({ ...b, a1: order.indexOf(b.a1), a2: order.indexOf(b.a2) })), places: order.flatMap((i) => p[i].toArray()) };
};
/** How far apart the two are, laid over each other as said: the farthest of the atoms. */
const farthest = (a: Stood, b: Stood) => {
  const over = laidOver(a, b)!;
  const middle = (p: readonly THREE.Vector3[]) => p.reduce((s, v) => s.add(v), new THREE.Vector3()).divideScalar(p.length);
  const [p, q] = [points(a), points(b)];
  const [c, d] = [middle(p), middle(q)];
  return Math.max(...p.map((v, i) => v.clone().sub(c).distanceTo(q[over.to[i]].clone().sub(d).applyQuaternion(over.turn))));
};

/** Bromochlorofluoromethane. */
const HALOFORM = built([["C"], ["F", 0, 1.4], ["Cl", 0, 1.8, 1], ["Br", 0, 1.9, 1, 109.5, 2, 120], ["H", 0, 1.1, 1, 109.5, 2, 240]]);
/** Butane, its middle bond at `deg`: four carbons, then the hydrogens, those of each carbon after the one before's. */
const butane = (deg: number) =>
  built([
    ["C"], ["C", 0, 1.53], ["C", 1, 1.53, 0, 112], ["C", 2, 1.53, 1, 112, 0, deg],
    ["H", 0, 1.1, 1, 110, 2, 60], ["H", 0, 1.1, 1, 110, 2, 180], ["H", 0, 1.1, 1, 110, 2, 300],
    ["H", 1, 1.1, 2, 109, 3, deg + 120], ["H", 1, 1.1, 2, 109, 3, deg - 120],
    ["H", 2, 1.1, 1, 109, 0, deg + 120], ["H", 2, 1.1, 1, 109, 0, deg - 120],
    ["H", 3, 1.1, 2, 110, 1, 60], ["H", 3, 1.1, 2, 110, 1, 180], ["H", 3, 1.1, 2, 110, 1, 300],
  ]);
const butene = (deg: number) => built([["C"], ["C", 0, 1.5], ["C", 1, 1.34, 0, 122], ["C", 2, 1.5, 1, 122, 0, deg]], { "1-2": 2 });
/** 1,3-Difluoroallene, its two ends at `deg` from each other. */
const allene = (deg: number): Stood => {
  const end = (x: number, out: number, at: number) => [1, -1].map((s) => new THREE.Vector3(x + out, s * 1.17 * Math.cos(at * rad), s * 1.17 * Math.sin(at * rad)));
  const p = [new THREE.Vector3(), new THREE.Vector3(1.3, 0, 0), new THREE.Vector3(-1.3, 0, 0), ...end(1.3, 0.67, 0), ...end(-1.3, -0.67, deg)];
  return {
    atoms: ["C", "C", "C", "F", "H", "F", "H"].map((el) => ({ el, x: 0, y: 0, z: 0 })) as Stood["atoms"],
    bonds: [[0, 1, 2], [0, 2, 2], [1, 3, 1], [1, 4, 1], [2, 5, 1], [2, 6, 1]].map(([a1, a2, order]) => ({ a1, a2, order })) as Stood["bonds"],
    places: p.flatMap((v) => v.toArray()),
  };
};
/** A ring of six with a chlorine on it, its double bonds the one way round or the other. */
const chlorobenzene = (first: 0 | 1): Stood => {
  const p = Array.from({ length: 6 }, (_, i) => new THREE.Vector3(1.39 * Math.cos(i * 60 * rad), 1.39 * Math.sin(i * 60 * rad), 0));
  return {
    atoms: [...p.map(() => ({ el: "C", x: 0, y: 0, z: 0 })), { el: "Cl", x: 0, y: 0, z: 0 }] as Stood["atoms"],
    bonds: [...p.map((_, i) => ({ a1: i, a2: (i + 1) % 6, order: i % 2 === first ? 2 : 1 })), { a1: 0, a2: 6, order: 1 }] as Stood["bonds"],
    places: [...p, new THREE.Vector3(3.1, 0, 0)].flatMap((v) => v.toArray()),
  };
};
const some = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 2, -0.5).normalize(), 2.2);
const identity = (n: number) => Array.from({ length: n }, (_, i) => i);

describe("one molecule laid over another of its compound", () => {
  it("lays a turned copy over the first by the turn back, atom for atom", () => {
    const a = butane(180);
    const over = laidOver(a, turnedBy(a, some))!;
    expect(over.to).toEqual(identity(14));
    expect(over.turn.angleTo(some.clone().invert())).toBeLessThan(1e-3);
    expect(farthest(a, turnedBy(a, some))).toBeLessThan(1e-4);
  });

  it("finds each atom whatever order the other has them in", () => {
    const order = [3, 0, 4, 2, 1];
    const b = renumbered(turnedBy(HALOFORM, some), order);
    const over = laidOver(HALOFORM, b)!;
    expect(over.to.map((j) => order[j])).toEqual(identity(5));
    expect(farthest(HALOFORM, b)).toBeLessThan(1e-4);
  });

  it("tells an isotope from the atoms it stands among, in any order", () => {
    const heavy: Stood = { ...butane(180), atoms: butane(180).atoms.map((x, i) => (i === 12 ? { ...x, isotope: 2 } : x)) };
    const order = [12, 3, 13, 2, 11, 1, 9, 10, 0, 8, 7, 6, 5, 4];
    const over = laidOver(heavy, renumbered(turnedBy(heavy, some), order))!;
    expect(order[over.to[12]]).toBe(12);
    expect(farthest(heavy, renumbered(turnedBy(heavy, some), order))).toBeLessThan(1e-4);
  });

  it("takes a ring's double bonds either way round for one", () => {
    expect(laidOver(chlorobenzene(0), chlorobenzene(1))!.to).toEqual(identity(7));
  });

  it("goes from one conformer to another, no carbon's hydrogens changing hands", () => {
    const [a, b] = [butane(180), turnedBy(butane(65), some)];
    const over = laidOver(a, b)!;
    expect([...over.to].sort((x, y) => x - y)).toEqual(identity(14));
    const [p, q] = [points(a), points(b)];
    const hand = (v: readonly THREE.Vector3[], o: number, [i, j, k]: number[]) => Math.sign(v[i].clone().sub(v[o]).dot(v[j].clone().sub(v[o]).cross(v[k].clone().sub(v[o]))));
    for (const [o, three] of [[0, [4, 5, 6]], [1, [0, 2, 7]], [2, [1, 3, 9]], [3, [11, 12, 13]]] as const) expect(hand(q, over.to[o], three.map((i) => over.to[i]))).toBe(hand(p, o, [...three]));
  });

  it("does not lay a molecule over its mirror image", () => {
    expect(laidOver(HALOFORM, mirrored(HALOFORM))).toBeNull();
    // (one without a hand is its own)
    expect(laidOver(butane(180), mirrored(butane(180)))).not.toBeNull();
    expect(laidOver(butane(65), mirrored(butane(65)))).not.toBeNull();
  });

  it("keeps the hand of a sulfur with three bonds, and lets a nitrogen's go: that turns through itself", () => {
    const three = (el: string, orders = {}) => built([[el], ["O", 0, 1.5], ["C", 0, 1.8, 1, 106], ["Cl", 0, 2, 1, 106, 2, 110]], orders);
    expect(laidOver(three("S", { "0-1": 2 }), mirrored(three("S", { "0-1": 2 })))).toBeNull();
    expect(laidOver(three("S", { "0-1": 2 }), turnedBy(three("S", { "0-1": 2 }), some))).not.toBeNull();
    expect(laidOver(three("N"), mirrored(three("N")))!.to).toEqual(identity(4));
  });

  it("does not take a double bond from one side to the other, nor two on end from one hand to the other", () => {
    expect(laidOver(butene(0), butene(180))).toBeNull();
    expect(laidOver(butene(180), turnedBy(butene(175), some))).not.toBeNull();
    expect(laidOver(allene(90), allene(-90))).toBeNull();
    expect(laidOver(allene(90), turnedBy(allene(85), some))).not.toBeNull();
  });

  it("is of one compound only: another atom, charge, isotope or bond is another", () => {
    const a = butane(180);
    const other = (i: number, by: object): Stood => ({ ...a, atoms: a.atoms.map((x, k) => (k === i ? { ...x, ...by } : x)) });
    expect(laidOver(a, other(4, { el: "F" }))).toBeNull();
    expect(laidOver(a, other(1, { charge: 1 }))).toBeNull();
    expect(laidOver(a, other(4, { isotope: 2 }))).toBeNull();
    expect(laidOver(a, { ...a, bonds: a.bonds.map((b, i) => (i ? b : { ...b, order: 2 })) })).toBeNull();
    expect(laidOver(a, HALOFORM)).toBeNull();
  });

  it("holds two apart that say another hand of one bond", () => {
    const a = butane(180);
    const said = (label: string): Stood => ({ ...a, stereo: { atoms: {}, bonds: { 1: label } } });
    expect(laidOver(said("M"), said("P"))).toBeNull();
    expect(laidOver(said("M"), said("M"))).not.toBeNull();
    expect(laidOver(said("M"), a)).not.toBeNull();
  });
});

/** The four directions of a tetrahedral atom. */
const TETRAHEDRAL = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map(([x, y, z]) => new THREE.Vector3(x, y, z).normalize());
/** A molecule of tetrahedral carbons and what is on them; `centres`, each carbon and its four neighbours. */
type Tree = { el: string[]; bonds: [number, number][]; at: THREE.Vector3[]; centres: { c: number; on: number[] }[] };

/** A random one, every torsion of it random; or another conformer of `like`, the hand of its carbon `flip` turned over. */
function tree(rnd: () => number, most: number, like?: Tree, flip?: number): Tree {
  const m: Tree = { el: ["C"], bonds: [], at: [new THREE.Vector3()], centres: [] };
  const open: { c: number; parent: number; back: THREE.Vector3 | null }[] = [{ c: 0, parent: -1, back: null }];
  let carbons = 1;
  while (open.length) {
    const { c, parent, back } = open.shift()!;
    const turn = back && new THREE.Quaternion().setFromAxisAngle(back, rnd() * 2 * Math.PI).multiply(new THREE.Quaternion().setFromUnitVectors(TETRAHEDRAL[0], back));
    const out = turn ? TETRAHEDRAL.slice(1).map((d) => d.clone().applyQuaternion(turn)) : TETRAHEDRAL.map((d) => d.clone());
    const same = like?.centres.find((x) => x.c === c);
    const els = same
      ? same.on.filter((x) => x !== parent).map((x) => like!.el[x])
      : out.map(() => {
          const r = rnd();
          if (r < 0.42 && carbons < most) return carbons++, "C";
          return r < 0.8 ? "H" : ["F", "Cl", "O", "Br"][Math.floor(rnd() * 4)];
        });
    if (flip === c) [out[0], out[1]] = [out[1], out[0]];
    const on = parent < 0 ? [] : [parent];
    out.forEach((d, i) => {
      const k = m.el.push(els[i]) - 1;
      m.bonds.push([c, k]);
      m.at.push(m.at[c].clone().addScaledVector(d, els[i] === "H" ? 1.1 : 1.5));
      on.push(k);
      if (els[i] === "C") open.push({ c: k, parent: c, back: d.clone().negate() });
    });
    m.centres.push({ c, on });
  }
  return m;
}

describe("random molecules", () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const stood = (m: Tree): Stood => ({ atoms: m.el.map((el) => ({ el, x: 0, y: 0, z: 0 })) as Stood["atoms"], bonds: m.bonds.map(([a1, a2]) => ({ a1, a2, order: 1 })) as Stood["bonds"], places: m.at.flatMap((v) => v.toArray()) });
  /** A branch in letters, alike for two that are but for their hands. */
  const branch = (m: Tree, c: number, from: number): string => `${m.el[c]}(${m.bonds.flatMap(([a, b]) => (a === c && b !== from ? [branch(m, b, c)] : b === c && a !== from ? [branch(m, a, c)] : [])).sort().join()})`;
  const hand = (at: readonly THREE.Vector3[], [o, ...t]: readonly number[]) => {
    const [u, v, w] = t.map((x) => at[x].clone().sub(at[o]));
    return Math.sign(u.dot(v.cross(w)));
  };

  it("each is laid over another conformer of it, renumbered: bond on bond, every centre's hand kept; and never over one with its only stereocentre turned over", () => {
    const n = { bonds: 0, hands: 0, taken: 0, missed: 0 };
    let chiral = 0;
    for (let k = 0; k < 150; k++) {
      const a = tree(rnd, 3 + Math.floor(rnd() * 7));
      const b = tree(rnd, 0, a);
      const order = a.el.map((_, i) => i).map((i) => [rnd(), i]).sort((p, q) => p[0] - q[0]).map(([, i]) => i);
      const over = laidOver(stood(a), renumbered(stood(b), order));
      if (!over) {
        n.missed++;
        continue;
      }
      const to = over.to.map((j) => order[j]);
      const key = (i: number, j: number) => `${Math.min(i, j)},${Math.max(i, j)}`;
      const bonds = new Set(a.bonds.map(([i, j]) => key(i, j)));
      if (new Set(to).size !== to.length || a.bonds.some(([i, j]) => !bonds.has(key(to[i], to[j])))) n.bonds++;
      if (a.centres.some(({ on }) => hand(a.at, on) !== hand(b.at, on.map((x) => to[x])))) n.hands++;
      const stereo = a.centres.filter(({ c, on }) => new Set(on.map((x) => branch(a, x, c))).size === 4);
      if (stereo.length !== 1) continue;
      chiral++;
      if (laidOver(stood(a), renumbered(stood(tree(rnd, 0, a, stereo[0].c)), order))) n.taken++;
    }
    expect(n).toEqual({ bonds: 0, hands: 0, taken: 0, missed: 0 });
    expect(chiral).toBeGreaterThan(20);
  });

  it("a CH2 at the end of a double bond is one, its two hydrogens numbered either way", () => {
    const at = [[0, 0, 0], [1.34, 0, 0], [-0.75, 1.3, 0], [-0.55, -0.95, 0], [1.9, 0.95, 0], [1.9, -0.95, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const fluoroethene: Stood = { atoms: ["C", "C", "F", "H", "H", "H"].map((el) => ({ el, x: 0, y: 0, z: 0 })) as Stood["atoms"], bonds: [[0, 1, 2], [0, 2, 1], [0, 3, 1], [1, 4, 1], [1, 5, 1]].map(([a1, a2, order]) => ({ a1, a2, order })) as Stood["bonds"], places: at.flatMap((v) => v.toArray()) };
    const other = renumbered(fluoroethene, [0, 1, 2, 3, 5, 4]);
    expect(laidOver(fluoroethene, other)!.to).toEqual([0, 1, 2, 3, 5, 4]);
    expect(farthest(fluoroethene, other)).toBeCloseTo(0, 6);
  });
});
